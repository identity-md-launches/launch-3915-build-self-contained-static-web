import { getAddress, parseEther } from 'viem';
import { sepolia } from 'viem/chains';
import { createConfig, fallback, http } from 'wagmi';
import { coinbaseWallet, injected } from 'wagmi/connectors';

export const SITE_NAME = 'Plane Sound';

export const SOUND_NFT = getAddress('0xe059a4e65541df3020d3d9b127bcf96e6ca6c839');
export const BINDER = getAddress('0x812d4e8e239ae4648821101a7ed1b899f1be8ea7');
export const COLLECTIONS = [
  { address: getAddress('0x95824a17108570cb59184c64e74382f8fa97a7a4'), name: 'Plane Art', contract: 'MockPlaneArtNFT' },
  { address: getAddress('0x24838cc97d21184c8afa6a4f893e9f64f29f7810'), name: 'Plane Level Cascade', contract: 'MockPlaneLevelCascade' },
] as const;

export const MAX_SUPPLY = 10_000;
export const MINT_FEE = parseEther('0.005');
export const BIND_FEE = parseEther('0.001');

export const PUBLIC_RPC = 'https://ethereum-sepolia-rpc.publicnode.com';
/** A wallet that does not know Sepolia is offered this RPC, not the third-party default viem ships. */
export const chain = { ...sepolia, rpcUrls: { default: { http: [PUBLIC_RPC] } } } as const;
const RPC_KEY = 'plane-sound-rpc';

/** A visitor's own endpoint is tried first. The public node is always the fallback. */
export function readCustomRpc(): string {
  try {
    return localStorage.getItem(RPC_KEY) ?? '';
  } catch {
    return '';
  }
}
export function saveCustomRpc(url: string) {
  if (url) localStorage.setItem(RPC_KEY, url);
  else localStorage.removeItem(RPC_KEY);
}

const customRpc = readCustomRpc();
const httpOptions = { batch: { batchSize: 12 }, timeout: 15_000, retryCount: 2 };

export const config = createConfig({
  chains: [chain],
  // EIP-6963 discovery lists every installed extension under its own name.
  multiInjectedProviderDiscovery: true,
  connectors: [injected(), coinbaseWallet({ appName: SITE_NAME })],
  transports: {
    [chain.id]: fallback([...(customRpc ? [http(customRpc, httpOptions)] : []), http(PUBLIC_RPC, httpOptions)]),
  },
});

declare module 'wagmi' {
  interface Register {
    config: typeof config;
  }
}

const explorer = chain.blockExplorers.default.url;
export const links = {
  address: (a: string) => `${explorer}/address/${a}`,
  tx: (h: string) => `${explorer}/tx/${h}`,
  token: (id: bigint | number) => `${explorer}/nft/${SOUND_NFT}/${id}`,
  source: 'https://github.com/identity-md-launches/launch-3912-build-test-independently-review/tree/c33ac7687c106d25d9ea1c5a3e48b477142b6cf4',
  spec: 'https://pds.ein.place/drop/launch-20261223/plane-sound-nft-spec.md',
  studio: 'https://pds.ein.place/drop/launch-20261223/tiled-planes-studio/',
  mathematics: 'https://pds.ein.place/drop/mathematics/',
  shelf: 'https://pds.ein.place/',
};
