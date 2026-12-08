import { dateTime, money } from './api.js';

export function BalancePanels({ wallet }) {
  if (!wallet) return null;

  return (
    <div className="balance-grid">
      <section className="balance-panel">
        <div>
          <div className="balance-label">GBP Available Balance</div>
          <div className="balance-value">{money(wallet.availableMinor)}</div>
          <div className="balance-meta">
            Wallet balance {money(wallet.balanceMinor)} · Reserved {money(wallet.reservedMinor)}
          </div>
        </div>
        <div className="balance-foot">
          <span>
            Pending: {wallet.pending.count} · {money(wallet.pending.totalMinor)}
          </span>
          <span>{wallet.frozen ? 'Wallet frozen' : 'Wallet active'}</span>
        </div>
      </section>

      <section className="balance-panel aed">
        <div>
          <div className="balance-label">AED Equivalent</div>
          <div className="balance-value">{money(wallet.aed.amountMinor, 'AED')}</div>
          <div className="balance-meta">
            Conversion of the same GBP balance at {wallet.aed.rate.toFixed(4)} {wallet.aed.quote} per{' '}
            {wallet.aed.base}
          </div>
        </div>
        <div className="balance-foot">
          <span>Rate updated {dateTime(wallet.aed.updatedAt)}</span>
        </div>
      </section>
    </div>
  );
}
