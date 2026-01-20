"use client";

import { useState, useMemo } from "react";
import { useProgram } from "@/hooks/useProgram";
import { web3, BN } from "@coral-xyz/anchor";

export default function CampaignCard({ account, publicKey }: { account: any, publicKey: web3.PublicKey }) {
    const { program, wallet } = useProgram();
    const [amount, setAmount] = useState("");
    const [loading, setLoading] = useState(false);

    // Parse data
    const raised = account.raisedAmount.toNumber() / web3.LAMPORTS_PER_SOL;
    const target = account.targetAmount.toNumber() / web3.LAMPORTS_PER_SOL;
    const progress = Math.min((raised / target) * 100, 100);
    const isOwner = wallet?.publicKey.toBase58() === account.admin.toBase58();

    // Milestone info
    const currentMilestoneId = account.currentMilestoneId;
    const currentMilestone = account.milestones[currentMilestoneId];
    const nextMilestone = currentMilestone ? {
        desc: currentMilestone.description,
        amount: currentMilestone.amount.toNumber() / web3.LAMPORTS_PER_SOL,
        status: Object.keys(currentMilestone.status)[0], // anchor enum is { pending: {} }
        votesFor: currentMilestone.votesFor.toNumber() / web3.LAMPORTS_PER_SOL,
        votesAgainst: currentMilestone.votesAgainst.toNumber() / web3.LAMPORTS_PER_SOL,
    } : null;

    const handleDonate = async () => {
        if (!program || !wallet) return;
        setLoading(true);
        try {
            const [backerPda] = web3.PublicKey.findProgramAddressSync(
                [Buffer.from("backer"), publicKey.toBuffer(), wallet.publicKey.toBuffer()],
                program.programId
            );

            await program.methods.donate(new BN(parseFloat(amount) * web3.LAMPORTS_PER_SOL))
                .accounts({
                    campaign: publicKey,
                    backer: backerPda,
                    user: wallet.publicKey,
                    systemProgram: web3.SystemProgram.programId,
                })
                .rpc();
            alert("Donation successful!");
            window.location.reload(); // simple refresh
        } catch (err) {
            console.error(err);
            alert("Donation failed");
        } finally {
            setLoading(false);
        }
    };

    const handleVote = async (vote: boolean) => {
        if (!program || !wallet) return;
        setLoading(true);
        try {
            const [backerPda] = web3.PublicKey.findProgramAddressSync(
                [Buffer.from("backer"), publicKey.toBuffer(), wallet.publicKey.toBuffer()],
                program.programId
            );

            await program.methods.voteMilestone(currentMilestoneId, vote)
                .accounts({
                    campaign: publicKey,
                    backer: backerPda,
                    user: wallet.publicKey
                })
                .rpc();
            alert("Vote cast!");
            window.location.reload();
        } catch (err) {
            console.error(err);
            alert("Voting failed: " + (err as Error).message);
        } finally {
            setLoading(false);
        }
    };

    const handleWithdraw = async () => {
        if (!program || !wallet) return;
        setLoading(true);
        try {
            await program.methods.withdrawMilestone()
                .accounts({
                    campaign: publicKey,
                    user: wallet.publicKey
                })
                .rpc();
            alert("Milestone funds withdrawn!");
            window.location.reload();
        } catch (err) {
            console.error(err);
            alert("Withdraw failed");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="bg-gray-800 rounded-xl p-6 border border-gray-700 hover:border-purple-500 transition-all">
            <div className="flex justify-between items-start mb-4">
                <div>
                    <h3 className="text-xl font-bold text-white">{account.name}</h3>
                    <p className="text-gray-400 text-sm">{account.description}</p>
                </div>
                <div className="text-right">
                    <span className="text-green-400 font-mono font-bold">{raised} SOL</span>
                    <span className="text-gray-500 text-sm"> / {target} SOL</span>
                </div>
            </div>

            {/* Progress Bar */}
            <div className="w-full bg-gray-700 rounded-full h-2.5 mb-6">
                <div className="bg-purple-600 h-2.5 rounded-full" style={{ width: `${progress}%` }}></div>
            </div>

            {/* Milestone Section */}
            <div className="bg-gray-900 rounded p-4 mb-4">
                <h4 className="text-sm font-semibold text-gray-300 mb-2">
                    Current Milestone #{currentMilestoneId}
                </h4>
                {nextMilestone ? (
                    <div className="space-y-2 text-sm">
                        <div className="flex justify-between">
                            <span className="text-gray-400">Task:</span>
                            <span>{nextMilestone.desc}</span>
                        </div>
                        <div className="flex justify-between">
                            <span className="text-gray-400">Ask:</span>
                            <span>{nextMilestone.amount} SOL</span>
                        </div>
                        <div className="flex justify-between">
                            <span className="text-gray-400">Status:</span>
                            <span className="uppercase text-yellow-500 font-bold">{nextMilestone.status}</span>
                        </div>

                        {/* Voting UI */}
                        <div className="mt-4 flex gap-2">
                            <button onClick={() => handleVote(true)} disabled={loading} className="flex-1 bg-green-900 text-green-300 py-1 rounded hover:bg-green-800">
                                Vote YES
                            </button>
                            <button onClick={() => handleVote(false)} disabled={loading} className="flex-1 bg-red-900 text-red-300 py-1 rounded hover:bg-red-800">
                                Vote NO
                            </button>
                        </div>

                        {/* Owner Withdraw UI */}
                        {isOwner && nextMilestone.status === 'approved' && (
                            <button onClick={handleWithdraw} disabled={loading} className="w-full mt-2 bg-blue-600 text-white py-2 rounded font-bold hover:bg-blue-500">
                                Withdraw Funds
                            </button>
                        )}
                    </div>
                ) : (
                    <p className="text-gray-500">All milestones completed!</p>
                )}
            </div>

            {/* Donate Input */}
            <div className="flex gap-2 mt-4 border-t border-gray-700 pt-4">
                <input
                    type="number"
                    placeholder="SOL"
                    className="w-20 p-2 bg-gray-900 rounded border border-gray-600 text-center"
                    value={amount}
                    onChange={e => setAmount(e.target.value)}
                />
                <button
                    onClick={handleDonate}
                    disabled={loading}
                    className="flex-1 bg-gradient-to-r from-purple-500 to-pink-500 text-white font-bold rounded hover:opacity-90 transition-opacity"
                >
                    Back Project
                </button>
            </div>
        </div>
    );
}
