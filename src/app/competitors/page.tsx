import type { Metadata } from "next";
import { Source_Serif_4 } from "next/font/google";
import { displayValue, entityLabel, evidenceId, fieldLabel, getCompetitorDashboard, money, stockLabel } from "@/lib/competitors/dashboard";
import { baselineStrategicReport } from "@/lib/competitors/strategic-report";
import Download from "./download";
import styles from "./watch.module.css";

const heading = Source_Serif_4({ subsets: ["latin"], variable: "--cw-heading", display: "swap" });
export const metadata: Metadata = { title: "Competitor Watch | GapRadar", description: "Compare synthetic historical pricing, promotions and documents. Not live competitor monitoring." };
const date = (iso: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(iso));

export default function CompetitorsPage() {
  const data = getCompetitorDashboard();
  const { runs, changes, products, sources } = data;
  const strategy = baselineStrategicReport(changes);
  const max = Math.max(1, ...runs.flatMap(r => r.prices.map(p => p.sellingPricePaise)));
  return (
    <main className={`${styles.page} ${heading.variable}`}>
      <div className={styles.inner}>
        <header className={styles.intro}>
          <p className={styles.eyebrow}>Category intelligence / Pricing and product changes</p>
          <h1>Competitor Watch</h1>
          <p>Compare prices, promotions and product information over time. Check the evidence before deciding how to respond.</p>
          <p className={styles.notice}><strong>Sample data. Not real customers or live competitor prices.</strong> Built-in synthetic snapshots only. No live collection or scheduled delivery. The public strategy preview is calculated without AI.</p>
          <p>Coverage is not accuracy. The number of observations does not establish market coverage or business impact.</p>
          <Download json={JSON.stringify(data, null, 2)} />
        </header>
        <dl className={styles.metrics}>
          <div><dt>Products in sample</dt><dd>{products.length}</dd></div>
          <div><dt>Historical snapshots</dt><dd>{runs.length}</dd></div>
          <div><dt>Changed fields</dt><dd>{changes.counts.changes}</dd></div>
          <div><dt>Information changes</dt><dd>{changes.counts.knowledgeChanges}</dd></div>
        </dl>
        <section className={styles.section} aria-labelledby="changes-heading">
          <h2 id="changes-heading">What changed</h2>
          <p>{changes.comparisons} adjacent snapshot comparison(s). {changes.counts.coverageChanges} coverage changes. Field counts are not distinct products or separate price cuts.</p>
          {changes.events.length === 0 ? <p>No changes to report. At least two comparable observations are needed.</p> : changes.events.map(e => (
            <article key={e.id} className={styles.event}>
              <div><h3>{entityLabel(e.entityId)}</h3><p>{fieldLabel[e.field]} · {e.classification === "change" ? "Recorded change" : e.classification === "knowledge_change" ? "Information status changed" : "Observation coverage changed"}</p></div>
              <div className={styles.values}><p><span>Before</span> {displayValue(e.field, e.before)}</p><p><span>After</span> {displayValue(e.field, e.after)}</p>{e.percentChange !== null && <p><strong>{e.percentChange > 0 ? "+" : ""}{e.percentChange}%</strong> relative change</p>}</div>
              <p className={styles.refs}>{e.previousEvidence && <a href={`#${evidenceId(e.previousRunId, e.entityType, e.entityId)}`}>Earlier evidence</a>}{e.currentEvidence && <a href={`#${evidenceId(e.currentRunId, e.entityType, e.entityId)}`}>Later evidence</a>}</p>
            </article>
          ))}
          <p>Unknown stock is not a stockout. A different document fingerprint does not identify what changed in the document.</p>
        </section>
        <section className={styles.section} aria-labelledby="strategy-heading">
          <h2 id="strategy-heading">What to investigate next</h2>
          <p>Rule-based strategy preview from {strategy.comparisons} synthetic comparison(s). Not an AI-generated report. Human review required before action.</p>
          {strategy.actions.length === 0 && <p>No evidence-backed actions available.</p>}
          {strategy.actions.map(a => <article key={a.id} className={styles.product}>
            <h3>{a.priority}. {a.title} — {entityLabel(a.entityId)}</h3>
            <p>{a.experiment}</p><p><strong>Measure:</strong> {a.kpi}</p><p><strong>Risk:</strong> {a.risk}</p>
            <p className={styles.refs}>{changes.events.filter(e => a.eventIds.includes(e.id)).map(e => <a key={e.id} href={`#${evidenceId(e.currentEvidence ? e.currentRunId : e.previousRunId, e.entityType, e.entityId)}`}>{fieldLabel[e.field]} evidence</a>)}</p>
          </article>)}
        </section>
        <section className={styles.section} aria-labelledby="prices-heading">
          <h2 id="prices-heading">Historical pricing</h2>
          <p>Selling prices in INR, with comparable price per 100g where pack weight is recorded. Bars share a zero baseline and the same scale.</p>
          {products.length === 0 && <p>No product observations available.</p>}
          {products.map(product => <div className={styles.product} key={product.id}>
            <h3>{entityLabel(product.id)}</h3>
            <table className={styles.table}><thead><tr><th scope="col">Date (UTC)</th><th scope="col">Selling price</th><th scope="col">Per 100g</th></tr></thead><tbody>
              {product.observations.map(o => <tr key={o.runId}><th scope="row">{date(o.observedAt)}{o.price && <><br/><a href={`#${evidenceId(o.runId, "product", product.id)}`}>Evidence</a></>}</th><td>{o.price ? <>{money(o.price.sellingPricePaise)}<div aria-hidden="true" className={styles.track}><div className={styles.bar} style={{ width: `${100 * o.price.sellingPricePaise / max}%` }} /></div></> : "Not observed"}</td><td>{money(o.price?.pricePer100gPaise ?? null)}</td></tr>)}
            </tbody></table>
          </div>)}
        </section>
        <section className={styles.section} aria-labelledby="source-heading">
          <h2 id="source-heading">Source permissions</h2>
          <p>These are candidate brands, not the sample products above. Automated collection is disabled for all five.</p>
          <table className={styles.table}><thead><tr><th scope="col">Candidate brand</th><th scope="col">Collection status</th></tr></thead><tbody>{sources.map(s => <tr key={s.id}><th scope="row">{s.brand}</th><td><strong>{s.decision === "restricted" ? "Restricted" : "Permission unverified"}</strong><p>{s.rationale}</p><p>Register reviewed: {s.reviewedOn}{s.policyUrl && <> · <a href={s.policyUrl}>Policy reference</a></>}</p></td></tr>)}</tbody></table>
        </section>
        <section className={styles.section} aria-labelledby="evidence-heading">
          <h2 id="evidence-heading">Observation evidence</h2>
          <p>Original calculated fixture records, with exact timestamps and references. References are internal identifiers, not live website links.</p>
          {runs.map(run => <section className={styles.product} key={run.runId}>
            <h3>{date(run.observedAt)}</h3><p className={styles.wrap}>Run: {run.runId}</p><p className={styles.wrap}>SHA-256: {run.contentHash}</p>
            {run.prices.map(p => <article className={styles.evidence} id={evidenceId(run.runId, "product", p.productId)} key={p.productId}>
              <h4>{entityLabel(p.productId)}</h4><p>{money(p.sellingPricePaise)} selling price · {money(p.mrpPaise)} MRP · {p.packWeightGrams === null ? "Weight not recorded" : `${p.packWeightGrams} g`} · {stockLabel(p.availability)}</p><p>{p.promotion ?? "No recorded offer"}</p><p className={styles.wrap}>{p.evidenceReference}</p>
            </article>)}
            {run.documents.map(d => <article className={styles.evidence} id={evidenceId(run.runId, "document", d.documentId)} key={d.documentId}><h4>{entityLabel(d.documentId)}</h4><p className={styles.wrap}>SHA-256: {d.sha256}</p><p className={styles.wrap}>{d.evidenceReference}</p></article>)}
          </section>)}
        </section>
        <section className={styles.section}><h2>Limits of this demonstration</h2>{changes.limitations.map(l => <p key={l}>{l}</p>)}</section>
      </div>
    </main>
  );
}
