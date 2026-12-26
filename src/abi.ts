import { parseAbi } from 'viem';

/** Structs and signatures from src/PlaneSoundNFT.sol and src/PlaneSoundBinder.sol at commit c33ac768. */
export const soundNftAbi = parseAbi([
  'struct SoundLayer { uint8 voice; uint16 gainBps; int16 panBps; int8 octave; int16 detuneCents; uint8 pulses; int8 rotation; uint8 direction; uint16 durationCentiBeats; bool respond; bool muted; int8[] melody; }',
  'struct SoundWorldInput { string name; uint8 scale; int16 rootCents; uint16 speedBps; bool boardEnabled; uint32 epoch; bytes32 bundleHash; string bundleCid; SoundLayer[] layers; }',
  'function totalSupply() view returns (uint256)',
  'function ownerOf(uint256 tokenId) view returns (address)',
  'function creatorOf(uint256 tokenId) view returns (address)',
  'function recipeHashOf(uint256 tokenId) view returns (bytes32)',
  'function recipeClaimed(bytes32 recipe) view returns (bool)',
  'function recipeHash(SoundWorldInput input) pure returns (bytes32)',
  'function soundWorld(uint256 tokenId) view returns (SoundWorldInput)',
  'function tokenURI(uint256 tokenId) view returns (string)',
  'function mintSoundWorld(SoundWorldInput input) payable returns (uint256 tokenId)',
  'function pendingWithdrawals(address account) view returns (uint256)',
  'function claimEarnings()',
  'event SoundWorldMinted(uint256 indexed tokenId, address indexed creator, bytes32 indexed recipeHash)',
  'event EarningsClaimed(address indexed account, uint256 amount)',
  'error SoldOut()',
  'error DuplicateRecipe()',
  'error InvalidName()',
  'error InvalidCid()',
  'error InvalidWorld()',
  'error InvalidLayerCount()',
  'error InvalidLayer(uint256 index)',
  'error IncorrectFee()',
  'error NothingToClaim()',
  'error PaymentFailed()',
  'error ERC721NonexistentToken(uint256 tokenId)',
  'error ERC721InvalidReceiver(address receiver)',
]);

export const binderAbi = parseAbi([
  'function boundSound(address collection, uint256 planeTokenId) view returns (uint256)',
  'function bindSound(address planeContract, uint256 planeTokenId, uint256 soundTokenId) payable',
  'function clearSound(address planeContract, uint256 planeTokenId)',
  'function pendingWithdrawals(address account) view returns (uint256)',
  'function claimEarnings()',
  'event SoundBound(address indexed planeContract, uint256 indexed planeTokenId, uint256 indexed soundTokenId, address binder)',
  'event SoundCleared(address indexed planeContract, uint256 indexed planeTokenId, uint256 indexed soundTokenId, address binder)',
  'error InvalidCollection()',
  'error NotPlaneOwner()',
  'error InvalidSound()',
  'error NoBinding()',
  'error IncorrectFee()',
  'error NothingToClaim()',
  'error PaymentFailed()',
  'error ERC721NonexistentToken(uint256 tokenId)',
]);

export const planeAbi = parseAbi([
  'function totalSupply() view returns (uint256)',
  'function ownerOf(uint256 tokenId) view returns (address)',
  'function mint() returns (uint256 tokenId)',
  'event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)',
  'error ERC721NonexistentToken(uint256 tokenId)',
  'error ERC721InvalidReceiver(address receiver)',
]);
