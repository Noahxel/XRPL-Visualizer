import * as THREE from "three";

/** XRPL transaction type → Three.js color mapping */
export const TX_COLORS: Record<string, THREE.Color> = {
  Payment:              new THREE.Color(0x00ff88),
  OfferCreate:          new THREE.Color(0xffaa00),
  OfferCancel:          new THREE.Color(0xff6600),
  TrustSet:             new THREE.Color(0x00ccff),
  AccountSet:           new THREE.Color(0x8866ff),
  EscrowCreate:         new THREE.Color(0xff00ff),
  EscrowFinish:         new THREE.Color(0xff44aa),
  EscrowCancel:         new THREE.Color(0xff2244),
  NFTokenMint:          new THREE.Color(0xffee00),
  NFTokenBurn:          new THREE.Color(0xff4400),
  NFTokenCreateOffer:   new THREE.Color(0xffcc44),
  NFTokenAcceptOffer:   new THREE.Color(0x44ff88),
  URITokenMint:         new THREE.Color(0xddff00),
  SetRegularKey:        new THREE.Color(0x6688ff),
  SignerListSet:        new THREE.Color(0x4466cc),
  DepositPreauth:       new THREE.Color(0x44aaff),
  CheckCreate:          new THREE.Color(0xcc88ff),
  CheckCash:            new THREE.Color(0xaa66ff),
  CheckCancel:          new THREE.Color(0x9944cc),
  PaymentChannelCreate: new THREE.Color(0x00ffcc),
  PaymentChannelClaim:  new THREE.Color(0x00ddaa),
  PaymentChannelFund:   new THREE.Color(0x00bb88),
  AMMCreate:            new THREE.Color(0xff88ff),
  AMMDeposit:           new THREE.Color(0x88ffcc),
  AMMWithdraw:          new THREE.Color(0xff8844),
  AMMVote:              new THREE.Color(0x88aaff),
  Clawback:             new THREE.Color(0xff0044),
};

export const DEFAULT_COLOR = new THREE.Color(0xaaaaaa);

/** TX type info for educational info bubbles */
export const TX_TYPE_INFO: Record<string, { desc: string; example: string }> = {
  Payment:              { desc: "Transfer XRP or issued tokens from one account to another.", example: '{\n  "TransactionType": "Payment",\n  "Account": "rSender...",\n  "Destination": "rReceiver...",\n  "Amount": "1000000"\n}' },
  OfferCreate:          { desc: "Place an order on the XRPL DEX to trade currencies.", example: '{\n  "TransactionType": "OfferCreate",\n  "TakerPays": {"currency":"USD","value":"100","issuer":"r..."},\n  "TakerGets": "50000000"\n}' },
  OfferCancel:          { desc: "Cancel an existing DEX order.", example: '{\n  "TransactionType": "OfferCancel",\n  "OfferSequence": 7\n}' },
  TrustSet:             { desc: "Create or modify a trust line for holding issued tokens.", example: '{\n  "TransactionType": "TrustSet",\n  "LimitAmount": {"currency":"USD","value":"1000","issuer":"r..."}\n}' },
  AccountSet:           { desc: "Modify account properties and flags.", example: '{\n  "TransactionType": "AccountSet",\n  "SetFlag": 8\n}' },
  EscrowCreate:         { desc: "Lock XRP in escrow with time or crypto-condition release.", example: '{\n  "TransactionType": "EscrowCreate",\n  "Destination": "rReceiver...",\n  "Amount": "10000000"\n}' },
  EscrowFinish:         { desc: "Complete an escrow and release the locked XRP.", example: '{\n  "TransactionType": "EscrowFinish",\n  "Owner": "rOwner...",\n  "OfferSequence": 7\n}' },
  EscrowCancel:         { desc: "Cancel an expired escrow and return XRP to creator.", example: '{\n  "TransactionType": "EscrowCancel",\n  "Owner": "rOwner...",\n  "OfferSequence": 7\n}' },
  NFTokenMint:          { desc: "Mint a new NFT on the XRPL.", example: '{\n  "TransactionType": "NFTokenMint",\n  "NFTokenTaxon": 0,\n  "Flags": 8\n}' },
  NFTokenBurn:          { desc: "Permanently destroy an NFT.", example: '{\n  "TransactionType": "NFTokenBurn",\n  "NFTokenID": "000100001E..."\n}' },
  NFTokenCreateOffer:   { desc: "Create a buy or sell offer for an NFT.", example: '{\n  "TransactionType": "NFTokenCreateOffer",\n  "NFTokenID": "000100001E...",\n  "Amount": "1000000"\n}' },
  NFTokenAcceptOffer:   { desc: "Accept an existing buy or sell offer for an NFT.", example: '{\n  "TransactionType": "NFTokenAcceptOffer",\n  "NFTokenSellOffer": "AAB092..."\n}' },
  SetRegularKey:        { desc: "Assign a regular key pair for signing transactions.", example: '{\n  "TransactionType": "SetRegularKey",\n  "RegularKey": "rRegular..."\n}' },
  SignerListSet:        { desc: "Set up multi-signing for an account.", example: '{\n  "TransactionType": "SignerListSet",\n  "SignerQuorum": 2\n}' },
  AccountDelete:        { desc: "Delete an account and send remaining XRP to a destination.", example: '{\n  "TransactionType": "AccountDelete",\n  "Destination": "rDest..."\n}' },
  CheckCreate:          { desc: "Create a deferred payment check.", example: '{\n  "TransactionType": "CheckCreate",\n  "Destination": "rDest...",\n  "SendMax": "10000000"\n}' },
  CheckCash:            { desc: "Redeem a check for payment.", example: '{\n  "TransactionType": "CheckCash",\n  "CheckID": "49647F0D...",\n  "Amount": "10000000"\n}' },
  DepositPreauth:       { desc: "Pre-authorize an account to send payments.", example: '{\n  "TransactionType": "DepositPreauth",\n  "Authorize": "rAuthorized..."\n}' },
  AMMCreate:            { desc: "Create an AMM pool for a token pair.", example: '{\n  "TransactionType": "AMMCreate",\n  "Amount": "10000000",\n  "Amount2": {"currency":"USD","value":"100","issuer":"r..."}\n}' },
  AMMDeposit:           { desc: "Deposit assets into an AMM pool.", example: '{\n  "TransactionType": "AMMDeposit",\n  "Amount": "5000000"\n}' },
  AMMWithdraw:          { desc: "Withdraw assets from an AMM pool.", example: '{\n  "TransactionType": "AMMWithdraw",\n  "Amount": "5000000"\n}' },
  Clawback:             { desc: "Claw back issued tokens from a holder (issuer only).", example: '{\n  "TransactionType": "Clawback",\n  "Amount": {"currency":"USD","value":"50","issuer":"r..."}\n}' },
};

/** Shared constants */
export const RING_RADIUS = 1.03;
export const RIPPLE_EPOCH = 946684800;
