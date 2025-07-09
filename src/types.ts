import { Cluster } from '@solana/web3.js';

export type NetworkOptions = {
  network?: Cluster;
  endpoint?: string;
};

export const SUPPORTED_NETWORKS: Cluster[] = ['mainnet-beta', 'testnet', 'devnet'];

export const DEFAULT_NETWORK: Cluster = 'mainnet-beta';

export const DEFAULT_WALLET = `${process.env.HOME}/.config/solana/id.json`;

export const NETWORK_ENDPOINTS: Record<Cluster, string> = {
  'mainnet-beta': 'https://api.mainnet-beta.solana.com',
  'testnet': 'https://api.testnet.solana.com',
  'devnet': 'https://api.devnet.solana.com'
}; 


export type FireblocksSecrets = {
    apiKey?: string;
    secretKey?: string;
}
