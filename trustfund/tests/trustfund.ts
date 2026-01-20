import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { Trustfund } from "../target/types/trustfund";
import { expect } from "chai";

describe("trustfund", () => {
    // Configure the client to use the local cluster.
    const provider = anchor.AnchorProvider.env();
    anchor.setProvider(provider);

    const program = anchor.workspace.Trustfund as Program<Trustfund>;

    let campaignPda: anchor.web3.PublicKey;
    let campaignBump: number;

    const creator = anchor.web3.Keypair.generate();
    const donor1 = anchor.web3.Keypair.generate();
    const donor2 = anchor.web3.Keypair.generate();

    const campaignName = "My Portfolio Project";
    const campaignDesc = "Funding my trust fund project";

    // 5 SOL target
    const targetAmount = new anchor.BN(5_000_000_000);
    // Deadline: +7 days
    const deadline = new anchor.BN(Math.floor(Date.now() / 1000) + 7 * 86400);

    before(async () => {
        // Airdrop SOL to users
        await provider.connection.requestAirdrop(creator.publicKey, 10 * anchor.web3.LAMPORTS_PER_SOL);
        await provider.connection.requestAirdrop(donor1.publicKey, 10 * anchor.web3.LAMPORTS_PER_SOL);
        await provider.connection.requestAirdrop(donor2.publicKey, 10 * anchor.web3.LAMPORTS_PER_SOL);

        // Find PDA
        [campaignPda, campaignBump] = await anchor.web3.PublicKey.findProgramAddress(
            [Buffer.from("campaign"), creator.publicKey.toBuffer(), Buffer.from(campaignName)],
            program.programId
        );
    });

    it("Is initialized!", async () => {
        // Add logic to initialize campaign
        await program.methods
            .initialize(campaignName, campaignDesc, targetAmount, deadline)
            .accounts({
                campaign: campaignPda,
                user: creator.publicKey,
                systemProgram: anchor.web3.SystemProgram.programId,
            })
            .signers([creator])
            .rpc();

        const campaignAccount = await program.account.campaign.fetch(campaignPda);
        expect(campaignAccount.name).to.equal(campaignName);
        expect(campaignAccount.targetAmount.eq(targetAmount)).to.be.true;
        expect(campaignAccount.admin.toBase58()).to.equal(creator.publicKey.toBase58());
    });

    it("Adds milestones", async () => {
        // Add Milestone 1: MVP (2 SOL)
        await program.methods
            .addMilestone("MVP Release", new anchor.BN(2_000_000_000))
            .accounts({
                campaign: campaignPda,
                admin: creator.publicKey,
                user: creator.publicKey
            })
            .signers([creator])
            .rpc();

        // Add Milestone 2: Final Release (3 SOL)
        await program.methods
            .addMilestone("Final Release", new anchor.BN(3_000_000_000))
            .accounts({
                campaign: campaignPda,
                admin: creator.publicKey,
                user: creator.publicKey
            })
            .signers([creator])
            .rpc();

        const campaignAccount = await program.account.campaign.fetch(campaignPda);
        expect(campaignAccount.milestoneCount).to.equal(2);
        expect(campaignAccount.milestones[0].amount.toNumber()).to.equal(2_000_000_000);
    });

    it("Donates to campaign", async () => {
        const donationAmount = new anchor.BN(3_000_000_000); // 3 SOL

        const [backerPda] = await anchor.web3.PublicKey.findProgramAddress(
            [Buffer.from("backer"), campaignPda.toBuffer(), donor1.publicKey.toBuffer()],
            program.programId
        );

        await program.methods
            .donate(donationAmount)
            .accounts({
                campaign: campaignPda,
                backer: backerPda,
                user: donor1.publicKey,
                systemProgram: anchor.web3.SystemProgram.programId,
            })
            .signers([donor1])
            .rpc();

        const campaignAccount = await program.account.campaign.fetch(campaignPda);
        expect(campaignAccount.raisedAmount.eq(donationAmount)).to.be.true;

        const backerAccount = await program.account.backer.fetch(backerPda);
        expect(backerAccount.amountContributed.eq(donationAmount)).to.be.true;
    });

    it("Votes on Milestone 1", async () => {
        // Donor 1 votes YES
        const [backerPda] = await anchor.web3.PublicKey.findProgramAddress(
            [Buffer.from("backer"), campaignPda.toBuffer(), donor1.publicKey.toBuffer()],
            program.programId
        );

        // Milestone ID 0
        await program.methods
            .voteMilestone(0, true)
            .accounts({
                campaign: campaignPda,
                backer: backerPda,
                user: donor1.publicKey
            })
            .signers([donor1])
            .rpc();

        const campaignAccount = await program.account.campaign.fetch(campaignPda);
        // 3 SOL voted YES out of 3 SOL raised. > 50%. Should be Approved.
        // wait, milestone struct is inside Vec.
        // In TS, anchor decodes Vec<Milestone> properly.
        const m1 = campaignAccount.milestones[0];
        expect(m1.votesFor.toNumber()).to.equal(3_000_000_000);
        // Check status. Enum typically exported as object or needs mapping.
        // Assumption: Anchor outputs enums as { pending: {} }, { approved: {} } etc.
        expect(m1.status).to.have.property('approved');
    });

    it("Creator Withdraws Milestone 1", async () => {
        const preBalance = await provider.connection.getBalance(creator.publicKey);

        await program.methods
            .withdrawMilestone()
            .accounts({
                campaign: campaignPda,
                user: creator.publicKey
            })
            .signers([creator])
            .rpc();

        const postBalance = await provider.connection.getBalance(creator.publicKey);
        // Roughly 2 SOL added (minus fees)
        expect(postBalance - preBalance).to.be.greaterThan(1_900_000_000);

        const campaignAccount = await program.account.campaign.fetch(campaignPda);
        expect(campaignAccount.currentMilestoneId).to.equal(1);
        expect(campaignAccount.milestones[0].status).to.have.property('withdrawn');
    });
});
