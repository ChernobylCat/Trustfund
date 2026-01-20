use anchor_lang::prelude::*;

declare_id!("Fg6PaFpoGXkYsidMpWTK6W2BeZ7FEfcYkg476zPFsLnS");

#[program]
pub mod trustfund {
    use super::*;

    pub fn initialize(
        ctx: Context<Initialize>, 
        name: String, 
        description: String, 
        target_amount: u64,
        deadline: i64,
    ) -> Result<()> {
        let campaign = &mut ctx.accounts.campaign;
        campaign.admin = *ctx.accounts.user.key;
        campaign.name = name;
        campaign.description = description;
        campaign.target_amount = target_amount;
        campaign.raised_amount = 0;
        campaign.current_milestone_id = 0;
        campaign.milestone_count = 0;
        campaign.deadline = deadline;
        campaign.is_active = true;
        campaign.vault_bump = *ctx.bumps.get("campaign").unwrap();
        Ok(())
    }

    pub fn add_milestone(
        ctx: Context<AddMilestone>,
        description: String,
        amount: u64,
    ) -> Result<()> {
        let campaign = &mut ctx.accounts.campaign;
        require!(campaign.is_active, CustomError::CampaignInactive);
        require!(ctx.accounts.user.key() == campaign.admin, CustomError::Unauthorized);
        // Only admin can add milestones, and usually only before donations start or if flexible.
        // For simplicity, allowed anytime if active.

        // In a real app we'd check strict bounds or array limits.
        // Since we are using a Vec in a separate account or simpler structure, we simplified to embedded.
        // But wait, Campaign struct needs to hold them. 
        // Let's assume we pre-allocate or realloc. 
        // For MVP instruction flow, let's keep it simple: we define milestones in initialize or separate calls.
        // Due to realloc complexity in one-shot, let's just push to a vec if we have space.
        // NOTE: we need to handle realloc in `AddMilestone` context usually.
        
        let milestone = Milestone {
            description,
            amount,
            status: MilestoneStatus::Pending,
            votes_for: 0,
            votes_against: 0,
        };
        campaign.milestones.push(milestone);
        campaign.milestone_count += 1;
        Ok(())
    }

    pub fn donate(ctx: Context<Donate>, amount: u64) -> Result<()> {
        let campaign = &mut ctx.accounts.campaign;
        let backer = &mut ctx.accounts.backer;
        
        // Transfer SOL to Campaign PDA
        let ix = anchor_lang::solana_program::system_instruction::transfer(
            &ctx.accounts.user.key(),
            &campaign.key(),
            amount,
        );
        anchor_lang::solana_program::program::invoke(
            &ix,
            &[
                ctx.accounts.user.to_account_info(),
                campaign.to_account_info(),
                ctx.accounts.system_program.to_account_info(),
            ],
        )?;

        // Update State
        campaign.raised_amount = campaign.raised_amount.checked_add(amount).ok_or(CustomError::Overflow)?;
        
        // Init backer if new (handled by init_if_needed in Context, but we need to set data)
        if backer.amount_contributed == 0 {
            backer.campaign = campaign.key();
            backer.contributor = ctx.accounts.user.key();
            backer.last_voted_milestone = 0; 
        }
        backer.amount_contributed = backer.amount_contributed.checked_add(amount).ok_or(CustomError::Overflow)?;

        Ok(())
    }

    pub fn vote_milestone(ctx: Context<VoteMilestone>, milestone_id: u8, vote: bool) -> Result<()> {
        let campaign = &mut ctx.accounts.campaign;
        let backer = &mut ctx.accounts.backer;

        require!(campaign.is_active, CustomError::CampaignInactive);
        require!(backer.last_voted_milestone < (milestone_id + 1), CustomError::AlreadyVoted);
        require!(milestone_id == campaign.current_milestone_id, CustomError::InvalidMilestone);

        let milestone = &mut campaign.milestones[milestone_id as usize];
        require!(milestone.status == MilestoneStatus::Pending || milestone.status == MilestoneStatus::Voting, CustomError::InvalidMilestoneStatus);

        if vote {
            milestone.votes_for = milestone.votes_for.checked_add(backer.amount_contributed).ok_or(CustomError::Overflow)?;
        } else {
            milestone.votes_against = milestone.votes_against.checked_add(backer.amount_contributed).ok_or(CustomError::Overflow)?;
        }

        backer.last_voted_milestone = milestone_id + 1; // 1-based or just track ID
        milestone.status = MilestoneStatus::Voting;

        // Check for pass
        // Pass if > 50% of raised amount votes YES
        if milestone.votes_for > (campaign.raised_amount / 2) {
             milestone.status = MilestoneStatus::Approved;
        }

        Ok(())
    }

    pub fn withdraw_milestone(ctx: Context<WithdrawMilestone>) -> Result<()> {
        let campaign = &mut ctx.accounts.campaign;
        let milestone_id = campaign.current_milestone_id as usize;
        let milestone = &mut campaign.milestones[milestone_id];

        require!(milestone.status == MilestoneStatus::Approved, CustomError::MilestoneNotApproved);
        require!(ctx.accounts.user.key() == campaign.admin, CustomError::Unauthorized);

        // Transfer funds
        **campaign.to_account_info().try_borrow_mut_lamports()? -= milestone.amount;
        **ctx.accounts.user.to_account_info().try_borrow_mut_lamports()? += milestone.amount;

        milestone.status = MilestoneStatus::Withdrawn;
        campaign.current_milestone_id += 1;

        Ok(())
    }

    pub fn refund(ctx: Context<Refund>) -> Result<()> {
         let campaign = &mut ctx.accounts.campaign;
         let backer = &mut ctx.accounts.backer;

         // Refund condition: Campaign ended and Not met target OR cancelled
         let now = Clock::get()?.unix_timestamp;
         let failed = now > campaign.deadline && campaign.raised_amount < campaign.target_amount;
         
         // OR check if forced refund due to milestone rejection? 
         // For now, simple failed deadline logic.
         require!(failed || !campaign.is_active, CustomError::RefundNotAvailable);

         let refund_amount = backer.amount_contributed;
         require!(refund_amount > 0, CustomError::NoFundsToRefund);

         // Transfer
         **campaign.to_account_info().try_borrow_mut_lamports()? -= refund_amount;
         **ctx.accounts.user.to_account_info().try_borrow_mut_lamports()? += refund_amount;

         // Zero out backer
         backer.amount_contributed = 0;
         
         Ok(())
    }
}

#[derive(Accounts)]
#[instruction(name: String, description: String)]
pub struct Initialize<'info> {
    #[account(
        init, 
        payer = user, 
        space = 8 + 32 + 32 + 200 + 8 + 8 + 1 + 1 + 8 + 1 + 1 + (4 + 500) /* rough space */, 
        seeds = [b"campaign", user.key().as_ref(), name.as_bytes()], 
        bump
    )]
    pub campaign: Account<'info, Campaign>,
    #[account(mut)]
    pub user: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct AddMilestone<'info> {
    #[account(mut, has_one = admin)]
    pub campaign: Account<'info, Campaign>,
    #[account(mut)]
    pub admin: Signer<'info>, // user who is admin
    #[account(mut)]
    pub user: Signer<'info>, // Needed for compilation matches, but here user IS admin
}

#[derive(Accounts)]
pub struct Donate<'info> {
    #[account(mut)]
    pub campaign: Account<'info, Campaign>,
    #[account(
        init_if_needed,
        payer = user,
        space = 8 + 32 + 32 + 8 + 1,
        seeds = [b"backer", campaign.key().as_ref(), user.key().as_ref()],
        bump
    )]
    pub backer: Account<'info, Backer>,
    #[account(mut)]
    pub user: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct VoteMilestone<'info> {
    #[account(mut)]
    pub campaign: Account<'info, Campaign>,
    #[account(
        mut,
        seeds = [b"backer", campaign.key().as_ref(), user.key().as_ref()],
        bump
    )]
    pub backer: Account<'info, Backer>,
    #[account(mut)]
    pub user: Signer<'info>,
}

#[derive(Accounts)]
pub struct WithdrawMilestone<'info> {
    #[account(mut)]
    pub campaign: Account<'info, Campaign>,
    #[account(mut)]
    pub user: Signer<'info>,
}

#[derive(Accounts)]
pub struct Refund<'info> {
    #[account(mut)]
    pub campaign: Account<'info, Campaign>,
    #[account(
        mut,
        seeds = [b"backer", campaign.key().as_ref(), user.key().as_ref()],
        bump,
        close = user
    )]
    pub backer: Account<'info, Backer>,
    #[account(mut)]
    pub user: Signer<'info>,
}

#[account]
pub struct Campaign {
    pub admin: Pubkey,
    pub name: String,
    pub description: String,
    pub target_amount: u64,
    pub raised_amount: u64,
    pub current_milestone_id: u8,
    pub milestone_count: u8,
    pub deadline: i64,
    pub vault_bump: u8,
    pub is_active: bool,
    pub milestones: Vec<Milestone>,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug)]
pub struct Milestone {
    pub description: String,
    pub amount: u64,
    pub status: MilestoneStatus,
    pub votes_for: u64,
    pub votes_against: u64,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, PartialEq, Debug)]
pub enum MilestoneStatus {
    Pending,
    Voting,
    Approved,
    Withdrawn,
    Rejected,
}

#[account]
pub struct Backer {
    pub campaign: Pubkey,
    pub contributor: Pubkey,
    pub amount_contributed: u64,
    pub last_voted_milestone: u8,
}

#[error_code]
pub enum CustomError {
    #[msg("Campaign is not active")]
    CampaignInactive,
    #[msg("Unauthorized access")]
    Unauthorized,
    #[msg("Math Overflow")]
    Overflow,
    #[msg("Already voted on this milestone")]
    AlreadyVoted,
    #[msg("Invalid Milestone ID")]
    InvalidMilestone,
    #[msg("Invalid Milestone Status")]
    InvalidMilestoneStatus,
    #[msg("Milestone not approved yet")]
    MilestoneNotApproved,
    #[msg("Refund not available")]
    RefundNotAvailable,
    #[msg("No funds to refund")]
    NoFundsToRefund,
}
