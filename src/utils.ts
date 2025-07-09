import { BasePath, Fireblocks } from "@fireblocks/ts-sdk";
import { Connection, PublicKey } from "@solana/web3.js";
import { readFileSync } from "fs";
import { DEFAULT_NETWORK, FireblocksSecrets, NETWORK_ENDPOINTS, NetworkOptions } from "./types";

// Validate token address
export const isValidSolanaAddress = (address: string): boolean => {
    try {
      new PublicKey(address);
      return true;
    } catch {
      return false;
    }
  };

export const getFireblocks = (secrets: FireblocksSecrets) => {
    const apiKey = secrets.apiKey;
    const secretKey = secrets.secretKey ? readFileSync(secrets.secretKey, 'utf8') : undefined;

    return new Fireblocks({
        basePath: BasePath.Sandbox,
        apiKey: apiKey,
        secretKey: secretKey,
    });
}

// Create Solana connection
export const createConnection = (options: NetworkOptions): Connection => {
    const endpoint = options.endpoint || NETWORK_ENDPOINTS[options.network || DEFAULT_NETWORK];
    return new Connection(endpoint, 'confirmed');
  };
  
  // Validate URL
  const isValidUrl = (url: string): boolean => {
    try {
      new URL(url);
      return true;
    } catch {
      return false;
    }
  };
  