"use client";

import { useState } from "react";
import { useProgram } from "@/hooks/useProgram"; // Verify path
import { web3 } from "@coral-xyz/anchor";
import { BN } from "@coral-xyz/anchor";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";

export default function CreateCampaign() {
    const { program, wallet } = useProgram();
    const [name, setName] = useState("");
    const [description, setDescription] = useState("");
    const [target, setTarget] = useState("");
    const [deadlineDays, setDeadlineDays] = useState("");
    const [loading, setLoading] = useState(false);

    const createCampaign = async () => {
        if (!program || !wallet) return;
        setLoading(true);

        try {
            const targetAmount = new BN(parseFloat(target) * web3.LAMPORTS_PER_SOL);
            const deadline = new BN(Math.floor(Date.now() / 1000) + parseInt(deadlineDays) * 86400);

            const [campaignPda] = web3.PublicKey.findProgramAddressSync(
                [Buffer.from("campaign"), wallet.publicKey.toBuffer(), Buffer.from(name)],
                program.programId
            );

            await program.methods
                .initialize(name, description, targetAmount, deadline)
                .accounts({
                    campaign: campaignPda,
                    user: wallet.publicKey,
                    systemProgram: web3.SystemProgram.programId,
                })
                .rpc();

            alert("Campaign Created!");
            setName("");
            setDescription("");
            setTarget("");
        } catch (err) {
            console.error(err);
            alert("Error creating campaign: " + (err as Error).message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="p-6 bg-gray-800 rounded-xl shadow-lg border border-gray-700 max-w-md mx-auto mt-10">
            <h2 className="text-2xl font-bold mb-4 text-purple-400">Start a Campaign</h2>
            {!wallet ? (
                <div className="text-center"><WalletMultiButton /></div>
            ) : (
                <div className="space-y-4">
                    <input
                        type="text"
                        placeholder="Project Name"
                        className="w-full p-3 bg-gray-900 rounded border border-gray-600 focus:border-purple-500 outline-none"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                    />
                    <textarea
                        placeholder="Description"
                        className="w-full p-3 bg-gray-900 rounded border border-gray-600 focus:border-purple-500 outline-none"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                    />
                    <input
                        type="number"
                        placeholder="Target Amount (SOL)"
                        className="w-full p-3 bg-gray-900 rounded border border-gray-600 focus:border-purple-500 outline-none"
                        value={target}
                        onChange={(e) => setTarget(e.target.value)}
                    />
                    <input
                        type="number"
                        placeholder="Duration (Days)"
                        className="w-full p-3 bg-gray-900 rounded border border-gray-600 focus:border-purple-500 outline-none"
                        value={deadlineDays}
                        onChange={(e) => setDeadlineDays(e.target.value)}
                    />
                    <button
                        onClick={createCampaign}
                        disabled={loading}
                        className="w-full bg-purple-600 hover:bg-purple-700 text-white font-bold py-3 rounded transition-all"
                    >
                        {loading ? "Creating..." : "Launch Campaign"}
                    </button>
                </div>
            )}
        </div>
    );
}
