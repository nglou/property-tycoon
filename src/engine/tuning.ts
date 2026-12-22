export const TUNING = {
  startCash: 1500, goReward: 200,
  targets: { short: 7000, medium: 10000, long: 14000 },
  stationPrice: 200, stationRent: [25, 50, 100, 200], stationNeighbourPct: 0.2,
  districtRentFactor: 2,                   // unbuilt lot whose owner holds the whole district
  baseRentRate: 0.10,                      // base rent = round(price × rate)
  priceTiers: { res: [80, 120, 160], ind: [80, 120, 160], mall: [200, 260, 320], off: [220, 280, 340], road1: [100, 140], road2: [160, 220] },
  priceJitterSteps: 2,                     // price = tier + randInt(-2, 2) × 10
  mortgageRate: 0.5, unmortgageInterestPct: 10, sellBackRate: 0.5,   // whole percent, so unmortgage cost is exact
  eventRounds: 5, buildsPerTurn: 1, auctionMinBid: 10, auctionBidStep: 10,
  offerPriceMults: [1, 1.25, 1.5, 2, 2.5, 3], offerCashStep: 10,   // cash a rival offers for a space, × list price
  swapCash: [0, 50, -50, 100, -100],       // cash a rival adds to a swap; negative asks for it
  nearTargetShare: 0.8, logLimit: 50,
} as const;
