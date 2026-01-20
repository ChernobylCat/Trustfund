import { useAnchorWallet, useConnection } from "@solana/wallet-adapter-react";
import { AnchorProvider, Program, Idl, setProvider } from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";
import idl from "./idl.json";

const PROGRAM_ID = new PublicKey(idl.metadata.address);

export const useProgram = () => {
    const { connection } = useConnection();
    const wallet = useAnchorWallet();

    const program = useMemo(() => {
        if (!wallet) return null;

        const provider = new AnchorProvider(connection, wallet, {
            preflightCommitment: "processed",
        });
        setProvider(provider);

        return new Program(idl as Idl, PROGRAM_ID, provider);
    }, [connection, wallet]);

    return { program, wallet };
};

import { useMemo } from "react";
