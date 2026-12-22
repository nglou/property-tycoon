import type { RngState } from './rng';
import type { GameSetup } from './setup';
export type Zone = 'res' | 'mall' | 'ind' | 'off';
export type Style = 'hoarder' | 'builder' | 'trader';
export type Side = 'A' | 'B';
export type PlayerId = number;                       // seat index
export type SpaceKind = 'go' | 'lot' | 'station' | 'event';
export type BuildingId =
  | 'townhouses' | 'apartments' | 'condo' | 'park'
  | 'cornerShops' | 'shoppingMall' | 'cinema' | 'foodCourt'
  | 'workshop' | 'factory' | 'warehouse' | 'recycling'
  | 'smallOffice' | 'businessPark' | 'skyscraper' | 'hotel';
export type EventId =
  | 'housingBoom' | 'housingGlut' | 'shoppingSeason' | 'storeClosures' | 'industrialBoom'
  | 'factoryStrike' | 'businessExpo' | 'remoteWork' | 'buildingSubsidy' | 'transitFestival';

export interface Space {
  id: number; kind: SpaceKind; name: string;
  zone: Zone | 'mixed' | null;        // null for go, station and event
  districtId: number | null;          // lots only
  price: number;                      // lots and stations, 0 otherwise
  baseRent: number;                   // lots only, 0 otherwise
}
export interface District { id: number; name: string; lotIds: number[] }   // lotIds in lap order
export interface Board {
  spaces: Space[];                    // index === id, 48 entries
  districts: District[];
  splitZones: { 1: Record<Side, Zone>; 2: Record<Side, Zone> };
  available: BuildingId[];            // 12: three per zone
}
export interface Holding { owner: PlayerId | null; mortgaged: boolean; building: BuildingId | null; level: 0 | 1 | 2 | 3 }
export interface PlayerState {
  id: PlayerId; name: string; style: Style | null;  // null = the human
  cash: number; position: number; lap: number; bankrupt: boolean;
  lastOfferLap: Record<number, number>;              // target seat -> proposer's lap of last offer
}
export interface TurnState { dice: [number, number] | null; extraRollUsed: boolean; pendingExtraRoll: boolean; buildsUsed: number }
export interface Payment { from: PlayerId; to: PlayerId | null; amount: number; reason: string }
export interface TradeOffer { from: PlayerId; to: PlayerId; giveCash: number; giveSpaces: number[]; getCash: number; getSpaces: number[] }
export interface ActiveEvent { id: EventId; endsAfterRound: number }
export interface LogEntry { round: number; player: PlayerId | null; text: string }
export type Phase =
  | { kind: 'roll' }
  | { kind: 'chooseSide'; dice: [number, number]; split: 1 | 2; landing: Record<Side, number> }
  | { kind: 'buy'; spaceId: number }
  | { kind: 'auction'; spaceId: number; bidders: PlayerId[]; bids: Record<number, number> }
  | { kind: 'pay'; then: Phase }
  | { kind: 'trade'; offer: TradeOffer; resume: Phase }
  | { kind: 'manage' }
  | { kind: 'over'; winner: PlayerId | null; reason: 'target' | 'lastStanding' | 'humanBankrupt' };
export interface GameState {
  version: 1; setup: GameSetup; board: Board;
  holdings: Holding[];                // index === space id
  players: PlayerState[]; humanSeat: PlayerId | null;
  startingPlayer: PlayerId; current: PlayerId; round: number;   // round starts at 1
  turn: TurnState; phase: Phase; payments: Payment[];
  event: ActiveEvent | null; target: number; rng: RngState;
  forcedDice?: [number, number][];    // test-only queue, consumed before rng
  log: LogEntry[];                    // last TUNING.logLimit entries
}
export type Action =
  | { type: 'roll' } | { type: 'chooseSide'; side: Side }
  | { type: 'buy' } | { type: 'decline' } | { type: 'bid'; amount: number }
  | { type: 'build'; spaceId: number; building: BuildingId } | { type: 'sell'; spaceId: number }
  | { type: 'mortgage'; spaceId: number } | { type: 'unmortgage'; spaceId: number }
  | { type: 'proposeTrade'; offer: TradeOffer } | { type: 'respondTrade'; accept: boolean; reason: string }
  | { type: 'pay' } | { type: 'bankrupt' } | { type: 'endTurn' };
