import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { BaseError, ContractFunctionRevertedError, type Address, type Hex, type TransactionReceipt } from 'viem';
import { useConnection } from 'wagmi';
import { getBalance, multicall, readContract, waitForTransactionReceipt, writeContract } from 'wagmi/actions';
import { binderAbi, planeAbi, soundNftAbi } from './abi';
import { BINDER, chain, COLLECTIONS, config, SOUND_NFT } from './config';
import { ImportError, localRecipeHash, parseTokenUri, type SoundWorld } from './sound/recipe';

const nft = { address: SOUND_NFT, abi: soundNftAbi, chainId: chain.id } as const;
const binder = { address: BINDER, abi: binderAbi, chainId: chain.id } as const;

/* ---------- reads ---------- */

export const useSupply = () =>
  useQuery({
    queryKey: ['supply'],
    queryFn: async () => Number(await readContract(config, { ...nft, functionName: 'totalSupply' })),
    refetchInterval: 20_000,
  });

/** Metadata is immutable after mint, so a token is read once. */
export const useToken = (id: number | null) =>
  useQuery({
    queryKey: ['token', id],
    enabled: id !== null && id > 0,
    staleTime: Infinity,
    retry: (count, error) => count < 2 && !isMissingToken(error),
    queryFn: async () => parseTokenUri(await readContract(config, { ...nft, functionName: 'tokenURI', args: [BigInt(id!)] })),
  });

export const useProvenance = (id: number) =>
  useQuery({
    queryKey: ['provenance', id],
    queryFn: async () => {
      const args = [BigInt(id)] as const;
      const [owner, creator, hash] = await multicall(config, {
        allowFailure: false,
        chainId: chain.id,
        contracts: [
          { ...nft, functionName: 'ownerOf', args },
          { ...nft, functionName: 'creatorOf', args },
          { ...nft, functionName: 'recipeHashOf', args },
        ],
      });
      return { owner, creator, hash };
    },
  });

/** Runs recipeHash() and recipeClaimed() on Sepolia for the exact tuple that would be minted. */
export const usePreflight = (world: SoundWorld | null) => {
  const hash = world ? localRecipeHash(world) : null;
  return useQuery({
    queryKey: ['preflight', hash],
    enabled: world !== null,
    retry: 1,
    queryFn: async () => {
      const [onChain, claimed] = await Promise.all([
        readContract(config, { ...nft, functionName: 'recipeHash', args: [world!] }),
        readContract(config, { ...nft, functionName: 'recipeClaimed', args: [hash!] }),
      ]);
      return { hash: onChain, matches: onChain === hash, claimed };
    },
  });
};

export const useEthBalance = (account: Address | undefined) =>
  useQuery({
    queryKey: ['balance', account],
    enabled: !!account,
    queryFn: async () => (await getBalance(config, { address: account!, chainId: chain.id })).value,
  });

/** Owner is null when the plane does not exist. */
export const usePlane = (collection: Address, id: number | null) =>
  useQuery({
    queryKey: ['plane', collection, id],
    enabled: id !== null,
    queryFn: async () => {
      const args = [BigInt(id!)] as const;
      const [owner, sound] = await multicall(config, {
        chainId: chain.id,
        contracts: [
          { address: collection, abi: planeAbi, functionName: 'ownerOf', args },
          { ...binder, functionName: 'boundSound', args: [collection, ...args] },
        ],
      });
      if (sound.status === 'failure') throw sound.error;
      if (owner.status === 'failure' && !isMissingToken(owner.error)) throw owner.error;
      return { owner: owner.status === 'success' ? owner.result : null, sound: Number(sound.result) };
    },
  });

/** The test collections cannot list tokens by owner, so ownerOf is checked for the newest IDs. */
export const PLANE_SCAN = 500;
export const useOwnedPlanes = (collection: Address, account: Address | undefined) =>
  useQuery({
    queryKey: ['owned-planes', collection, account],
    enabled: !!account,
    queryFn: async () => {
      const base = { address: collection, abi: planeAbi, chainId: chain.id } as const;
      const total = Number(await readContract(config, { ...base, functionName: 'totalSupply' }));
      const ids = Array.from({ length: Math.min(total, PLANE_SCAN) }, (_, i) => total - i);
      if (!ids.length) return { ids: [], total };
      const owners = await multicall(config, {
        chainId: chain.id,
        contracts: ids.map((id) => ({ ...base, functionName: 'ownerOf' as const, args: [BigInt(id)] as const })),
      });
      return { ids: ids.filter((_, i) => owners[i]?.result === account), total };
    },
  });

export const usePending = (account: Address | undefined) =>
  useQuery({
    queryKey: ['pending', account],
    enabled: !!account,
    refetchInterval: 30_000,
    queryFn: async () => {
      const [mint, bind] = await multicall(config, {
        allowFailure: false,
        chainId: chain.id,
        contracts: [
          { ...nft, functionName: 'pendingWithdrawals', args: [account!] },
          { ...binder, functionName: 'pendingWithdrawals', args: [account!] },
        ],
      });
      return { mint, bind };
    },
  });

/* ---------- errors ---------- */

const revertName = (error: unknown): string | undefined => {
  if (!(error instanceof BaseError)) return undefined;
  const revert = error.walk((e) => e instanceof ContractFunctionRevertedError);
  return revert instanceof ContractFunctionRevertedError ? revert.data?.errorName : undefined;
};
export const isMissingToken = (error: unknown) => revertName(error) === 'ERC721NonexistentToken';

const REVERTS: Record<string, string> = {
  SoldOut: 'All 10,000 Sound Worlds are minted.',
  DuplicateRecipe: 'This exact recipe is already minted. Change any setting and try again.',
  InvalidName: 'The contract rejected the name. Use 1 to 64 plain ASCII characters.',
  InvalidCid: 'The contract rejected the bundle CID.',
  InvalidWorld: 'The contract rejected the scale, root or speed.',
  InvalidLayerCount: 'Use one to seven layers.',
  InvalidLayer: 'The contract rejected a layer. Check its settings.',
  IncorrectFee: 'The fee does not match the contract. Reload the page and try again.',
  InvalidCollection: 'The binder does not accept this plane collection.',
  NotPlaneOwner: 'Only the current owner of this plane can change its soundtrack.',
  InvalidSound: 'That Sound World does not exist.',
  NoBinding: 'This plane has no soundtrack to clear.',
  NothingToClaim: 'There is nothing to claim on this contract.',
  PaymentFailed: 'This account refused the payment. Your balance is still on the contract.',
  ERC721NonexistentToken: 'That token does not exist yet.',
  ERC721InvalidReceiver: 'This contract wallet cannot receive ERC-721 tokens.',
};

export function explain(error: unknown): string {
  const name = revertName(error);
  if (name && REVERTS[name]) return REVERTS[name];
  if (error instanceof ImportError) return error.message;
  const text = error instanceof BaseError ? `${error.shortMessage} ${error.details ?? ''}` : error instanceof Error ? error.message : String(error);
  if (/user rejected|user denied|rejected the request/i.test(text)) return 'You declined the request in your wallet. Nothing was sent.';
  if (/insufficient funds|exceeds the balance/i.test(text)) return 'This wallet does not hold enough Sepolia ETH for the fee and gas.';
  if (/timed out|failed to fetch|http request failed|fetch failed/i.test(text)) return 'Sepolia did not answer. Check your connection and try again.';
  return error instanceof BaseError ? error.shortMessage : text.slice(0, 200) || 'Something failed. Try again.';
}

/* ---------- writes ---------- */

export type TxState =
  | { status: 'idle' }
  | { status: 'checking' | 'signing' }
  | { status: 'pending'; hash: Hex }
  | { status: 'done'; hash: Hex; message: string }
  | { status: 'error'; message: string; hash?: Hex };

export interface TxPlan {
  /** Dry-run the call on Sepolia first, so a revert is explained before a wallet opens. */
  simulate: () => Promise<{ request: unknown }>;
  done: (receipt: TransactionReceipt) => string;
}

export function useTx() {
  const [state, setState] = useState<TxState>({ status: 'idle' });
  const client = useQueryClient();
  const run = useCallback(
    async ({ simulate, done }: TxPlan) => {
      let hash: Hex | undefined;
      try {
        setState({ status: 'checking' });
        const { request } = await simulate();
        setState({ status: 'signing' });
        hash = await writeContract(config, request as never); // typed by each simulateContract call
        setState({ status: 'pending', hash });
        const receipt = await waitForTransactionReceipt(config, { hash, chainId: chain.id });
        await client.invalidateQueries();
        setState({ status: 'done', hash: receipt.transactionHash, message: done(receipt) });
      } catch (error) {
        setState({ status: 'error', message: explain(error), hash });
      }
    },
    [client],
  );
  const reset = useCallback(() => setState({ status: 'idle' }), []);
  return { state, run, reset, busy: state.status === 'checking' || state.status === 'signing' || state.status === 'pending' };
}

/** The connected account, but only once the wallet is on Sepolia. */
export function useSigner() {
  const { address, chainId, isConnected } = useConnection();
  return { address, connected: isConnected, ready: isConnected && chainId === chain.id };
}

export const collectionName = (a: string) => COLLECTIONS.find((c) => c.address === a)?.name ?? 'Plane';
export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
