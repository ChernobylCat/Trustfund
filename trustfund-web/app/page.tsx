import Image from "next/image";

"use client";

import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import CreateCampaign from "@/components/CreateCampaign";
import CampaignList from "@/components/CampaignList"; // We will build this next

export default function Home() {
  return (
    <main className="min-h-screen p-8 max-w-7xl mx-auto">
      <header className="flex justify-between items-center mb-12">
        <div>
          <h1 className="text-4xl font-extrabold bg-gradient-to-r from-purple-400 to-pink-600 bg-clip-text text-transparent">
            TrustFund
          </h1>
          <p className="text-gray-400 mt-2">Milestone-based Crowdfunding on Solana</p>
        </div>
        <WalletMultiButton />
      </header>

      <div className="grid md:grid-cols-2 gap-12">
        <div>
          <h2 className="text-2xl font-bold mb-6 border-b border-gray-700 pb-2">Launch Project</h2>
          <CreateCampaign />
        </div>

        <div>
          <h2 className="text-2xl font-bold mb-6 border-b border-gray-700 pb-2">Top Campaigns</h2>
          <p className="text-gray-500">Campaigns will appear here...</p>
          <CampaignList />
        </div>
      </div>
    </main>
  );
}
