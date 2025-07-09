import { PublicKey, SYSVAR_CLOCK_PUBKEY, SYSVAR_RENT_PUBKEY, TransactionInstruction } from "@solana/web3.js";


export const SET_AUTHORITY_CHECKED_DISCRIMINATOR = 7;
export const SET_AUTHORITY_DISCRIMINATOR = 4;
export const UPGRADE_DISCRIMINATOR = 3;

export const LOADER_V3_PROGRAM_ADDRESS = new PublicKey("BPFLoaderUpgradeab1e11111111111111111111111");

export function getSetUpgradeAuthorityCheckedInstruction(programOrBufferAddress: PublicKey, currentAuthority: PublicKey, newAuthority: PublicKey) {
    const ix = new TransactionInstruction({
        keys: [
            { pubkey: programOrBufferAddress, isWritable: true, isSigner: false },
            { pubkey: currentAuthority, isWritable: false, isSigner: true },
            { pubkey: newAuthority, isWritable: false, isSigner: true },
        ],
        programId: LOADER_V3_PROGRAM_ADDRESS,
        data: Buffer.from([SET_AUTHORITY_CHECKED_DISCRIMINATOR,0,0,0]),
    });

    return ix;
}

export function getSetUpgradeAuthorityInstruction(programOrBufferAddress: PublicKey, currentAuthority: PublicKey, newAuthority: PublicKey) {
    const ix = new TransactionInstruction({
        keys: [
            { pubkey: programOrBufferAddress, isWritable: true, isSigner: false },
            { pubkey: currentAuthority, isWritable: false, isSigner: true },
            { pubkey: newAuthority, isWritable: false, isSigner: false },
        ],
        programId: LOADER_V3_PROGRAM_ADDRESS,
        data: Buffer.from([SET_AUTHORITY_DISCRIMINATOR,0,0,0]),
    });

    return ix;
}

export function getUpgradeInstruction(programAddress: PublicKey, programDataAccount: PublicKey, bufferAccount: PublicKey, authority: PublicKey, spillAccount: PublicKey) {
    const ix = new TransactionInstruction({
        keys: [
            { pubkey: programDataAccount, isWritable: true, isSigner: false },
            { pubkey: programAddress, isWritable: true, isSigner: false },
            { pubkey: bufferAccount, isWritable: true, isSigner: false },
            { pubkey: spillAccount, isWritable: true, isSigner: false },
            { pubkey: SYSVAR_RENT_PUBKEY, isWritable: false, isSigner: false },
            { pubkey: SYSVAR_CLOCK_PUBKEY, isWritable: true, isSigner: false },
            { pubkey: authority, isWritable: false, isSigner: true },
        ],
        programId: LOADER_V3_PROGRAM_ADDRESS,
        data: Buffer.from([UPGRADE_DISCRIMINATOR,0,0,0]),
    });
    
    return ix;
}


