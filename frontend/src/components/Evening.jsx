import { useEffect, useState } from 'react';
import { naira, signedNaira, plural } from '../format.js';
import { PriceSalesChart, CashChart, ShopperBar } from './Charts.jsx';
import { ConceptChip, ConceptModal } from './Concept.jsx';
import { stockValue } from '../engine/market.js';
import { BADGES } from '../engine/badges.js';
import { Icon } from '../art/icons.jsx';
import { Face } from '../art/people.jsx';

export default function Evening({ report: r, game, product, onNext }) {
  const [concept, setConcept] = useState(null);
  const [toast, setToast] = useState(r.newBadges.length > 0);
  const isLast = game.over;
  const kept = stockValue(game);
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(false), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  const b = r.business; // Weeks 3 and 4
  const gone = r.sold + (b?.ordered || 0);
  const rows = [
    { label: `Sales: ${r.sold} × ${naira(r.price)}`, value: r.revenue },
    ...(b?.ordered ? [{ label: `Wedding order: ${b.ordered} × ${naira(b.offer.price)}`, value: b.orderRevenue }] : []),
    { label: `Cost of the ${gone} ${gone === 1 ? product.unit : product.units} you sold`, value: -r.cogs },
    ...(r.spoiled ? [{ label: `Wasted: ${r.spoiled} ${product.units} spoiled`, value: -r.spoiledLoss }] : []),
    { label: 'Stall fee', value: -r.stallFee },
    ...(r.taxPaid ? [{ label: `Tax: ${r.sold} × ${naira(r.rules.tax)}`, value: -r.taxPaid }] : []),
    ...(r.fine ? [{ label: 'Fine for breaking the price law', value: -r.fine }] : []),
    ...(b?.wages ? [{ label: `Wages: ${b.helpers} × ${naira(b.wage)}`, value: -b.wages }] : []),
    ...(b?.offerCost ? [{ label: b.offer.id === 'THIEVES' ? 'Insurance' : 'Radio advert', value: -b.offerCost }] : []),
    ...(b?.stolen ? [{ label: 'Stolen by thieves', value: -b.stolen }] : []),
    ...(b?.earned ? [{ label: 'Interest on your savings', value: b.earned }] : []),
    ...(b?.interest ? [{ label: 'Interest on your loan', value: -b.interest }] : []),
  ];

  const saved = b?.deal && b.offer.save ? b.offer.save : 0;
  const borrowed = b?.deal && b.offer.id === 'LOAN' ? b.offer.amount : 0;

  const sellers = [
    { id: 'you', name: 'You', price: r.price, stock: r.stockStart, sold: r.sold, profit: r.profit },
    ...r.rivals,
  ].sort((a, b) => b.sold - a.sold);

  return (
    <div className="md-body md-stack">
      {/* Headline */}
      <div className="md-card md-headline">
        <div>
          <div className="md-label">Day {r.day} is over</div>
          <div className={`md-big-number ${r.profit >= 0 ? 'md-good' : 'md-bad'}`}>{signedNaira(r.profit)}</div>
          <div className="md-muted">{r.profit >= 0 ? 'Profit today' : 'Loss today'}. You sold {plural(r.sold, product.unit, product.units)}. {r.shoppers} shoppers came to the market.</div>
        </div>
        <div className="md-headline-side">
          <div>
            <div className="md-label">Cash now</div>
            <div className="md-num" style={{ fontSize: 26, fontWeight: 900 }}>{naira(r.cashEnd)}</div>
          </div>
          <div className="md-muted md-num">{r.marketShare > 0 ? `${Math.round(r.marketShare * 100)}% of all sales` : 'No sales'}</div>
        </div>
      </div>

      {/* Why */}
      <div className="md-card">
        <h3>What happened and why</h3>
        {r.guess && (
          <div className={`md-insight md-guess ${r.guess.right ? 'good' : 'tip'}`}>
            <div className="md-label">{r.guess.prompt}</div>
            <div className="md-insight-title">{r.guess.right ? `You were right: ${r.guess.said.toLowerCase()}` : `You said “${r.guess.said}”. The answer was “${r.guess.answer}”.`}</div>
            <div className="md-muted">{r.guess.why}</div>
            <ConceptChip id={r.guess.concept} onOpen={setConcept} />
          </div>
        )}
        {r.insights.map((ins) => (
          <div key={ins.title} className={`md-insight ${ins.tone}`}>
            <div>
              <div className="md-insight-title">{ins.title}</div>
              <div className="md-muted">{ins.text}</div>
              <ConceptChip id={ins.concept} onOpen={setConcept} />
            </div>
          </div>
        ))}
      </div>

      <div className="md-grid-charts">
        {/* Money */}
        <div className="md-card">
          <h3>Your money today</h3>
          {rows.map((row) => (
            <div key={row.label} className="md-summary-row">
              <span>{row.label}</span>
              <span className={`md-num ${row.value < 0 ? 'md-bad' : ''}`}>{row.value < 0 ? `−${naira(-row.value)}` : naira(row.value)}</span>
            </div>
          ))}
          <div className="md-summary-row total">
            <span>Profit</span>
            <span className={`md-num ${r.profit >= 0 ? 'md-good' : 'md-bad'}`}>{signedNaira(r.profit)}</span>
          </div>
          {(r.carried > 0 || r.upgradeCost > 0 || borrowed > 0 || b?.repaid > 0 || saved > 0 || b?.savingsBack > 0) && (
            <p className="md-hint">
              {r.carried > 0 && (isLast && kept > 0
                ? <>You still have {plural(r.carried, product.unit, product.units)}. They cost you {naira(kept)}, and that counts in your final total. </>
                : <>You still have {plural(r.carried, product.unit, product.units)} for tomorrow, so that stock isn't a cost yet. </>)}
              {r.upgradeCost > 0 && <>You also invested {naira(r.upgradeCost)} in upgrades. That's not counted as today's cost because it keeps helping for the rest of the game. </>}
              {borrowed > 0 && <>The {naira(borrowed)} you borrowed is not profit, because you must pay it back. </>}
              {saved > 0 && <>The {naira(saved)} in the bank is still yours, so it is not a cost. </>}
              {b?.savingsBack > 0 && <>The bank gave back the {naira(b.savingsBack - b.earned)} you saved. </>}
              {b?.repaid > 0 && <>You gave the bank its {naira(b.repaid - b.interest)} back. That's not a cost, because it was never yours. </>}
              This is why your cash changed by {signedNaira(r.cashEnd - r.cashStart)}, not by your profit.
            </p>
          )}
        </div>

        {/* Shoppers */}
        <div className="md-card">
          <h3>The {r.stats.noticedYou} shoppers who noticed your stall</h3>
          <ShopperBar stats={r.stats} />
          <div className="md-scroll-x"><table className="md-table" style={{ marginTop: 12 }}>
            <thead><tr><th>Seller</th><th className="r">Price</th><th className="r">Sold</th><th className="r">Had</th></tr></thead>
            <tbody>
              {sellers.map((s) => (
                <tr key={s.id} className={s.id === 'you' ? 'you' : ''}>
                  <td><span className="md-who"><Face who={s.id} size={34} /><span>{s.name}{s.leaving && <span className="md-bad"> · closing down</span>}</span></span></td>
                  <td className="r md-num">{naira(s.price)}</td>
                  <td className="r md-num">{s.sold}</td>
                  <td className="r md-num">{s.stock}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
      </div>

      <div className="md-grid-charts">
        <div className="md-card">
          <h3>Your price vs. sales</h3>
          <PriceSalesChart history={game.history} product={product} />
          <p className="md-hint">Each dot is one day. Over the game, see how your sales change as your price changes.</p>
        </div>
        <div className="md-card">
          <h3>Your cash</h3>
          <CashChart history={game.history} startCash={game.startCash} />
        </div>
      </div>

      <div className="md-actionbar">
        <button className="md-btn md-btn-primary md-btn-big" onClick={onNext}>
          {isLast ? 'Finish with a few questions' : `Start day ${r.day + 1}`}
        </button>
      </div>

      {concept && <ConceptModal id={concept} onClose={() => setConcept(null)} />}
      {toast && (
        <button type="button" className="md-toast" role="status" onClick={() => setToast(false)}>
          {r.newBadges.map((b) => <Icon key={b} name={b} size={44} />)}
          <span><strong>{r.newBadges.map((b) => BADGES[b].name).join(', ')}</strong>New badge{r.newBadges.length > 1 ? 's' : ''}. Tap to close.</span>
        </button>
      )}
    </div>
  );
}
