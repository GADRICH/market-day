// Small achievements that reward good market thinking.

export const BADGES = {
  first_profit: { name: 'In the money', text: 'Made your first profitable day.' },
  sold_out: { name: 'Sold out!', text: 'Sold every last unit in a day.' },
  zero_waste: { name: 'Perfect match', text: 'Sold almost all your stock without turning shoppers away.' },
  market_leader: { name: 'Market leader', text: 'Sold more than every rival in a day.' },
  investor: { name: 'Investor', text: 'Bought your first upgrade.' },
  survivor: { name: 'Survivor', text: 'Made it through every market day.' },
  doubled: { name: 'Money doubler', text: 'Finished with twice what you started with.' },
  big_day: { name: 'Big day', text: 'Made a profit of more than 3× your stall fee in one day.' },
};

export function awardBadges(have, r, { over, bust, total, startCash, upgrades }) {
  const earned = [];
  const give = (id) => {
    if (!have.includes(id) && !earned.includes(id)) earned.push(id);
  };
  if (r.profit > 0) give('first_profit');
  if (r.stockStart >= 5 && r.sold === r.stockStart) give('sold_out');
  if (r.stockStart >= 5 && r.sold >= r.stockStart * 0.95 && r.stats.missedSoldOut <= 2) give('zero_waste');
  if (r.topSeller) give('market_leader');
  if (upgrades.length) give('investor');
  if (r.profit > r.stallFee * 3) give('big_day');
  if (over && !bust) give('survivor');
  if (over && !bust && total >= startCash * 2) give('doubled');
  return { earned, all: [...have, ...earned] };
}
