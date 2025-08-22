import { Command } from "commander";
import { readFileSync } from "fs";
import { Fireblocks, BasePath, TransferPeerPathType } from "@fireblocks/ts-sdk";
import {
  ComputeBudgetInstruction,
  ComputeBudgetProgram,
  Keypair,
  NonceAccount,
  PublicKey,
  SystemProgram,
  Transaction,
  VersionedMessage,
  VersionedTransaction,
} from "@solana/web3.js";
import {
  SUPPORTED_NETWORKS,
  DEFAULT_NETWORK,
  NetworkOptions,
  NETWORK_ENDPOINTS,
  DEFAULT_WALLET,
  FireblocksSecrets,
} from "./types";
import chalk from "chalk";
import { createConnection, getFireblocks, isValidSolanaAddress } from "./utils";
import {
  getSetUpgradeAuthorityCheckedInstruction,
  getSetUpgradeAuthorityInstruction,
  getUpgradeInstruction,
} from "./loader-v3";

const program = new Command();

program.name("fireblocks").version("1.0.0").description("Fireblocks CLI");

program
  .command("set-upgrade-authority-checked")
  .description(
    "Sets the upgrade authority for a given program. This command requires that the new authority signs the transaction."
  )
  .option("-a, --apiKey <key>", "Fireblocks API key")
  .option("-s, --secretKey <secret>", "Fireblocks API secret file location")
  .option(
    "-k, --key <path>",
    "Path to the current authority keypair JSON file",
    DEFAULT_WALLET
  )
  .option(
    "-n, --network <network>",
    `The Solana network to use (${SUPPORTED_NETWORKS.join(", ")})`,
    DEFAULT_NETWORK
  )
  .option(
    "-u, --url <url>",
    "Custom RPC endpoint URL (overrides network option)"
  )
  .argument("<programAddress>", "The program address")
  .argument("<newAuthority>", "The public key of the new authority")
  .argument("<nonceAccount>", "The nonce account address")
  .action(
    async (
      programAddress: string,
      newAuthority: string,
      nonceAccount: string,
      options: FireblocksSecrets & NetworkOptions & { key: string }
    ) => {
      // Validate program ID
      if (!isValidSolanaAddress(programAddress)) {
        console.error(
          chalk.red("Error: Invalid program or buffer account address")
        );
        process.exit(1);
      }

      // Validate new authority address
      if (!isValidSolanaAddress(newAuthority)) {
        console.error(chalk.red("Error: Invalid new authority address"));
        process.exit(1);
      }

      // Validate new authority address
      if (!isValidSolanaAddress(nonceAccount)) {
        console.error(chalk.red("Error: Invalid nonce accouniy address"));
        process.exit(1);
      }

      let currentAuthorityKeypair: Keypair | null = null;

      try {
        currentAuthorityKeypair = Keypair.fromSecretKey(
          new Uint8Array(JSON.parse(readFileSync(options.key, "utf-8")))
        );
      } catch (error) {
        console.error(
          chalk.red(`Error: Invalid current authority keypair [${options.key}]`)
        );
        process.exit(1);
      }

      try {
        const connection = createConnection(options);
        const programPubkey = new PublicKey(programAddress);
        const newAuthorityPubkey = new PublicKey(newAuthority);
        const nonceAccountPubkey = new PublicKey(nonceAccount);

        // Get program account
        const programAccount = await connection.getAccountInfo(programPubkey);
        if (!programAccount) {
          throw new Error("Program or buffer account not found");
        }

        if (programAccount.data.length !== 36) {
          throw new Error("Program not initialized");
        }

        const programData = new PublicKey(programAccount.data.subarray(4, 36));

        const fireblocks = getFireblocks(options);

        const transaction = new Transaction();
        transaction.add(
          SystemProgram.nonceAdvance({
            authorizedPubkey: currentAuthorityKeypair.publicKey,
            noncePubkey: nonceAccountPubkey,
          })
        );
        //transaction.add(ComputeBudgetProgram.setComputeUnitLimit({units: 10000}));
        //transaction.add(ComputeBudgetProgram.setComputeUnitPrice({microLamports: 1000}));
        transaction.add(
          getSetUpgradeAuthorityCheckedInstruction(
            programData,
            currentAuthorityKeypair.publicKey,
            newAuthorityPubkey
          )
        );

        const accountInfo = await connection.getAccountInfo(nonceAccountPubkey);
        if (!accountInfo) {
          throw new Error("Nonce account not found");
        }
        const nonceAccountData = NonceAccount.fromAccountData(accountInfo.data);

        transaction.recentBlockhash = nonceAccountData.nonce;
        transaction.feePayer = currentAuthorityKeypair.publicKey;
        transaction.partialSign(currentAuthorityKeypair);

        const serializedTransaction = transaction.serialize({
          requireAllSignatures: false,
        });
        const encodedMessage = Buffer.from(serializedTransaction).toString(
          "base64"
        );

        const fbTransaction = await fireblocks.transactions.createTransaction({
          transactionRequest: {
            operation: "PROGRAM_CALL",
            extraParameters: {
              programCallData: encodedMessage,
              useDurableNonce: false,
            },
            source: {
              type: "VAULT_ACCOUNT",
              id: "1",
            },
            assetId: "SOL_TEST",
          },
        });

        console.log(fbTransaction);
      } catch (error) {
        console.error(
          chalk.red("Error:"),
          error instanceof Error ? error.message : String(error)
        );
        console.error(error);
        process.exit(1);
      }
    }
  );

program
  .command("set-upgrade-authority")
  .description(
    "Sets the upgrade authority for a given program. This command does not require that the new authority sign the transaction, which may lead to the permanent loss of the program authority."
  )
  .option("-a, --apiKey <key>", "Fireblocks API key")
  .option("-s, --secretKey <secret>", "Fireblocks API secret file location")
  .option(
    "-n, --network <network>",
    `The Solana network to use (${SUPPORTED_NETWORKS.join(", ")})`,
    DEFAULT_NETWORK
  )
  .option(
    "-u, --url <url>",
    "Custom RPC endpoint URL (overrides network option)"
  )
  .option("--nonce <nonce>", "Nonce account address")
  .argument("<programAddress>", "The program address")
  .argument("<currentAuthority>", "The public key of the current authority")
  .argument("<newAuthority>", "The public key of the new authority")
  .action(
    async (
      programAddress: string,
      currentAuthority: string,
      newAuthority: string,
      options: FireblocksSecrets & NetworkOptions
    ) => {
      // Validate program ID
      if (!isValidSolanaAddress(programAddress)) {
        console.error(
          chalk.red("Error: Invalid program or buffer account address")
        );
        process.exit(1);
      }

      // Validate new authority address
      if (!isValidSolanaAddress(newAuthority)) {
        console.error(chalk.red("Error: Invalid new authority address"));
        process.exit(1);
      }

      try {
        const connection = createConnection(options);
        const programPubkey = new PublicKey(programAddress);
        const newAuthorityPubkey = new PublicKey(newAuthority);
        const currentAuthorityPubkey = new PublicKey(currentAuthority);

        // Get program account
        const programAccount = await connection.getAccountInfo(programPubkey);
        if (!programAccount) {
          throw new Error("Program or buffer account not found");
        }

        if (programAccount.data.length !== 36) {
          throw new Error("Program not initialized");
        }

        const programData = new PublicKey(programAccount.data.subarray(4, 36));

        const fireblocks = getFireblocks(options);

        const transaction = new Transaction();
        transaction.add(
          getSetUpgradeAuthorityInstruction(
            programData,
            currentAuthorityPubkey,
            newAuthorityPubkey
          )
        );

        transaction.recentBlockhash = (
          await connection.getLatestBlockhash()
        ).blockhash;
        transaction.feePayer = currentAuthorityPubkey;

        const serializedTransaction = transaction.serialize({
          requireAllSignatures: false,
        });
        const encodedTransaction = Buffer.from(serializedTransaction).toString(
          "base64"
        );

        const fbTransaction = await fireblocks.transactions.createTransaction({
          transactionRequest: {
            operation: "PROGRAM_CALL",
            extraParameters: {
              programCallData: encodedTransaction,
            },
            source: {
              type: "VAULT_ACCOUNT",
              id: "1",
            },
            assetId: "SOL_TEST",
          },
        });

        console.log(fbTransaction);
      } catch (error) {
        console.error(
          chalk.red("Error:"),
          error instanceof Error ? error.message : String(error)
        );
        console.error(error);
        process.exit(1);
      }
    }
  );

program
  .command("upgrade")
  .description("Finalizes a program upgrade.")
  .option("-a, --apiKey <key>", "Fireblocks API key")
  .option("-s, --secretKey <secret>", "Fireblocks API secret")
  .option(
    "-n, --network <network>",
    `The Solana network to use (${SUPPORTED_NETWORKS.join(", ")})`,
    DEFAULT_NETWORK
  )
  .option(
    "-u, --url <url>",
    "Custom RPC endpoint URL (overrides network option)"
  )
  .option("--nonce <nonce>", "Nonce account address")
  .argument("<programAddress>", "The program address")
  .argument(
    "<bufferAccount>",
    "The buffer account address. This account must be managed by the program authority."
  )
  .argument("<authority>", "The authority address")
  .action(
    async (
      programAddress: string,
      bufferAccount: string,
      authority: string,
      options: FireblocksSecrets & NetworkOptions
    ) => {
      // Validate program ID

      if (!isValidSolanaAddress(programAddress)) {
        console.error(
          chalk.red("Error: Invalid program or buffer account address")
        );
        process.exit(1);
      }

      // Validate buffer account address
      if (!isValidSolanaAddress(bufferAccount)) {
        console.error(chalk.red("Error: Invalid buffer account address"));
        process.exit(1);
      }

      // Validate authority address
      if (!isValidSolanaAddress(authority)) {
        console.error(chalk.red("Error: Invalid authority address"));
        process.exit(1);
      }

      try {
        const connection = createConnection(options);
        const programPubkey = new PublicKey(programAddress);
        const bufferPubkey = new PublicKey(bufferAccount);
        const authorityPubkey = new PublicKey(authority);

        // Get program account
        const programAccount = await connection.getAccountInfo(programPubkey);
        if (!programAccount) {
          throw new Error("Program or buffer account not found");
        }

        if (programAccount.data.length !== 36) {
          throw new Error("Program not initialized");
        }

        const programData = new PublicKey(programAccount.data.subarray(4, 36));

        const fireblocks = getFireblocks(options);

        const transaction = new Transaction();
        transaction.add(
          getUpgradeInstruction(
            programPubkey,
            programData,
            bufferPubkey,
            authorityPubkey,
            authorityPubkey
          )
        );
        transaction.recentBlockhash = (
          await connection.getLatestBlockhash()
        ).blockhash;

        transaction.feePayer = authorityPubkey;

        const serializedTransaction = transaction.serialize({
          requireAllSignatures: false,
        });
        const encodedTransaction = Buffer.from(serializedTransaction).toString(
          "base64"
        );

        const fbTransaction2 = await fireblocks.transactions.createTransaction({
          transactionRequest: {
            operation: "PROGRAM_CALL",
            extraParameters: {
              programCallData: encodedTransaction,
            },
            source: {
              type: "VAULT_ACCOUNT",
              id: "1",
            },
            assetId: "SOL_TEST",
          },
        });

        console.log(fbTransaction2);
      } catch (error) {
        console.error(
          chalk.red("Error:"),
          error instanceof Error ? error.message : String(error)
        );
        console.error(error);
        process.exit(1);
      }
    }
  );

program
  .command("use-dumped-transaction-message")
  .description(
    "Submit a dumped transaction message from spl-token or solana CLI to Fireblocks (reads from stdin)"
  )
  .option("-a, --apiKey <key>", "Fireblocks API key")
  .option("-s, --secretKey <secret>", "Fireblocks API secret file location")
  .option(
    "-f, --file <path>",
    "Path to JSON file containing the dumped transaction message (optional, defaults to stdin)"
  )
  .option("--vault-id <id>", "Fireblocks vault account ID", "1")
  .option(
    "-n, --network <network>",
    "Solana network (mainnet-beta or devnet)",
    "devnet"
  )
  .action(
    async (
      options: FireblocksSecrets & {
        file?: string;
        vaultId: string;
        network: string;
      }
    ) => {
      try {
        let dumpedTransaction: any;

        // Read from file if specified, otherwise read from stdin
        if (options.file) {
          try {
            const fileContent = readFileSync(options.file, "utf-8");
            dumpedTransaction = JSON.parse(fileContent);
          } catch (error) {
            console.error(
              chalk.red(`Error reading file ${options.file}:`),
              error instanceof Error ? error.message : String(error)
            );
            process.exit(1);
          }
        } else {
          // Read from stdin
          try {
            let stdinData = "";

            // Set up a timeout to detect if no data is coming
            const timeout = setTimeout(() => {
              if (!stdinData && process.stdin.isTTY) {
                console.error(
                  chalk.red(
                    "Error: No input provided. Please pipe JSON data or use --file option."
                  )
                );
                process.exit(1);
              }
            }, 100);

            // Read all data from stdin
            process.stdin.setEncoding("utf8");

            for await (const chunk of process.stdin) {
              clearTimeout(timeout);
              stdinData += chunk;
            }

            if (!stdinData.trim()) {
              console.error(chalk.red("Error: No data received from stdin"));
              process.exit(1);
            }

            dumpedTransaction = JSON.parse(stdinData.trim());
          } catch (error) {
            console.error(
              chalk.red("Error parsing JSON from stdin:"),
              error instanceof Error ? error.message : String(error)
            );
            process.exit(1);
          }
        }

        // Validate the dumped transaction structure
        if (
          !dumpedTransaction.blockhash ||
          typeof dumpedTransaction.blockhash !== "string"
        ) {
          console.error(
            chalk.red(
              "Error: Invalid or missing blockhash in dumped transaction"
            )
          );
          process.exit(1);
        }

        if (
          !dumpedTransaction.message ||
          typeof dumpedTransaction.message !== "string"
        ) {
          console.error(
            chalk.red("Error: Invalid or missing message in dumped transaction")
          );
          process.exit(1);
        }

        // Map network to Fireblocks asset ID
        const assetId =
          options.network === "mainnet-beta"
            ? "SOL"
            : options.network === "devnet"
            ? "SOL_TEST"
            : (() => {
                console.error(
                  chalk.red(
                    `Error: Invalid network '${options.network}'. Must be 'mainnet-beta' or 'devnet'`
                  )
                );
                process.exit(1);
                return ""; // This will never be reached but satisfies TypeScript
              })();

        console.log(chalk.blue("Processing dumped transaction message..."));
        console.log(chalk.gray(`Network: ${options.network} (${assetId})`));
        console.log(chalk.gray(`Blockhash: ${dumpedTransaction.blockhash}`));
        console.log(
          chalk.gray(`Encoded message: ${dumpedTransaction.message}`)
        );

        // Initialize Fireblocks
        const fireblocks = getFireblocks(options);

        // Parse the message into a web3.js Transaction object
        const messageBuffer = Buffer.from(dumpedTransaction.message, 'base64');
        const versionedMessage = VersionedMessage.deserialize(messageBuffer);
        const versionedTransaction = new VersionedTransaction(versionedMessage);

        // Re-serialize the transaction without requiring signatures or verifying them
        const encodedMessage = Buffer.from(versionedTransaction.serialize()).toString('base64');

        // Create Fireblocks transaction
        const fbTransaction = await fireblocks.transactions.createTransaction({
          transactionRequest: {
            operation: "PROGRAM_CALL",
            extraParameters: {
              programCallData: encodedMessage,
              useDurableNonce: true,
            },
            source: {
              type: "VAULT_ACCOUNT",
              id: options.vaultId,
            },
            assetId: assetId,
          },
        });

        console.log(
          chalk.green("Transaction submitted to Fireblocks successfully!")
        );
        console.log(fbTransaction);
      } catch (error) {
        console.error(
          chalk.red("Error:"),
          error instanceof Error ? error.message : String(error)
        );
        console.error(error);
        process.exit(1);
      }
    }
  );

program.parse(process.argv);

// Show help if no arguments provided
if (!process.argv.slice(2).length) {
  program.outputHelp();
}
