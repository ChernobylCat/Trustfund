"use client";

import { useEffect, useState } from "react";
import { useProgram } from "@/hooks/useProgram";
import CampaignCard from "./CampaignCard";

export default function CampaignList() {
    const { program } = useProgram();
    const [campaigns, setCampaigns] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);

    const fetchCampaigns = async () => {
        if (!program) return;
        setLoading(true);
        try {
            const allCampaigns = await program.account.campaign.all();
            setCampaigns(allCampaigns);
        } catch (err) {
            console.error("Error fetching campaigns:", err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchCampaigns();
    }, [program]);

    if (loading) return <div className="text-center text-gray-500">Loading campaigns...</div>;

    return (
        <div className="space-y-6">
            {campaigns.length === 0 ? (
                <p className="text-gray-500">No campaigns found.</p>
            ) : (
                campaigns.map((c) => (
                    <CampaignCard key={c.publicKey.toBase58()} account={c.account} publicKey={c.publicKey} />
                ))
            )}
        </div>
    );
}
