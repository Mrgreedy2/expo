import { dateTime, money } from './api.js';

function amountOf(minor) {
  return money(minor).replace(/^[A-Z]{3}\s*/, '');
}

export function BalancePanels({ wallet }) {
  if (!wallet) return null;

  return (
    <div className="balance-grid">
      <section className="balance-card balance-card--primary">
        <span className="balance-art" aria-hidden="true" />
        <header className="balance-head">
          <span className="balance-mark" aria-hidden="true">
            £
          </span>
          <span className="balance-identity">
            <span className="balance-name">British Pound</span>
            <span className="balance-sub">Base currency</span>
          </span>
          <span className="balance-pill">GBP</span>
        </header>

        <div className="balance-figure">
          <span className="balance-caption">Available balance</span>
          <p className="balance-amount">
            <span className="balance-currency">£</span>
            {amountOf(wallet.availableMinor)}
          </p>
        </div>

        <div className="balance-foot">
          <span>
            Pending {wallet.pending.count} · {money(wallet.pending.totalMinor)}
          </span>
          <span className="balance-dot" aria-hidden="true" />
          <span>{wallet.frozen ? 'Wallet frozen' : 'Wallet active'}</span>
        </div>
      </section>

      <section className="balance-card balance-card--aed">
        <span className="balance-art" aria-hidden="true" />
        <header className="balance-head">
          <span className="flag-ae" aria-hidden="true" />
          <span className="balance-identity">
            <span className="balance-name">UAE Dirham</span>
            <span className="balance-sub">Indicative conversion</span>
          </span>
          <span className="balance-pill">AED</span>
        </header>

        <div className="balance-figure">
          <span className="balance-caption">AED equivalent</span>
          <p className="balance-amount">
            <span className="balance-currency">AED</span>
            {amountOf(wallet.aed.amountMinor)}
          </p>
        </div>

        <div className="balance-foot">
          <span>
            {wallet.aed.rate.toFixed(4)} {wallet.aed.quote} per {wallet.aed.base}
          </span>
          <span className="balance-dot" aria-hidden="true" />
          <span>Updated {dateTime(wallet.aed.updatedAt)}</span>
        </div>
      </section>
    </div>
  );
}
