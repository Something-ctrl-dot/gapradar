#!/usr/bin/env python3
"""GapRadar survey analytics, synthetic test data only.
Reads locally; emits aggregate JSON only. No network or AI calls.
Never use this version to publish or classify genuine primary research.
"""
import argparse
import csv
import json
import re
from collections import Counter
from pathlib import Path

PROBLEMS = ('High price', 'Unsatisfactory taste', 'Insufficient quantity',
            'Poor packaging', 'Loss of freshness', 'Limited availability',
            'Unclear nutritional information', 'Unsatisfactory ingredients',
            'Unpleasant texture', 'Inconvenient pack size', 'Other')
SEVERITY = ('Mildly frustrating', 'Moderately frustrating', 'Severely frustrating')
SINGLE = {
    4: ('Daily', 'Several times a week', 'Once a week', 'Several times a month', 'Less frequently'),
    6: ('Sample Brand A', 'Sample Brand B', 'Sample Brand C', 'Sample Brand D', 'Unbranded or local product', "Don't remember", 'Other'),
    7: ('Protein bar', 'Millet-based snack', 'Roasted snack', 'Makhana', 'Baked snack', 'Nuts or seeds', 'Granola or energy bar', 'Other'),
    9: ('Taste', 'Price', 'Nutritional value', 'Ingredients', 'Convenience', 'Quantity', 'Brand trust', 'Packaging', 'Other'),
    10: ('Below ₹50', '₹50–99', '₹100–199', '₹200–299', '₹300 or above', 'It varies considerably'),
    11: ('Yes', 'No'),
    17: ('1','2','3','4','5'),
    18: ('1 — Very unlikely','2 — Unlikely','3 — Neither likely nor unlikely','4 — Likely','5 — Very likely','Not applicable — no current problem'),
    19: ('Free product sample', 'First-purchase discount', 'Affordable trial pack', 'Combo or bundle offer', 'Buy one, get one free', 'No promotional offer needed', 'Other'),
    21: ('English', 'Hindi', 'Hinglish', 'Other or multiple languages', 'No written feedback provided'),
    22: ('18–24','25–34','35–44','45–54','55–64','65 or above','Prefer not to say'),
    23: ('Tier 1 — Major metropolitan city','Tier 2 — Mid-sized city','Tier 3 — Smaller city or town','Rural area or village','Not sure','Prefer not to say'),
}
MULTI = {
    5: ('Protein bars', 'Millet-based snacks', 'Roasted snacks', 'Makhana', 'Baked snacks', 'Nuts and seeds', 'Granola or energy bars', 'Other'),
    8: ('Supermarkets','Local retail stores','Quick-commerce platforms','E-commerce marketplaces','Brand websites','Other'),
    20: ('Instagram','YouTube','Influencer recommendations','Friends and family','Retail stores','Quick-commerce platforms','Online advertisements','Google search','Other'),
}
# Heading fragments guard against accidentally interpreting a different question as Qn.
HEADINGS = {
    1:'willing to participate',2:'past 30 days',3:'withdrawal code',4:'how frequently',
    5:'usually purchase',6:'which brand',7:'what type',8:'where do you usually purchase',
    9:'purchase decision',10:'typically spend',11:'any problem',15:'most recent experience',
    16:'one improvement',17:'how satisfied',18:'switching',19:'promotional offer',
    20:'discover new',21:'language',22:'age band',23:'where you currently live',
}


def read_survey(path):
    with Path(path).open(encoding='utf-8-sig', newline='') as f:
        reader = csv.DictReader(f, strict=True)
        headers = reader.fieldnames or []
        q = {}
        for h in headers:
            m = re.match(r'^Q(\d+)\.', h.strip())
            if m:
                n = int(m.group(1))
                if n in q: raise ValueError('Duplicate question number.')
                q[n] = h
        if (len(headers) != len(set(headers)) or set(q) != set(range(1,24))
                or set(headers) != set(q.values()) | {'Timestamp','data_label'}):
            raise ValueError('Unexpected CSV schema; expected Q1–Q23, Timestamp and data_label.')
        if any(fragment not in q[n].lower() for n,fragment in HEADINGS.items()):
            raise ValueError('Unexpected question wording; manual schema review required.')
        if all(s in q[n].lower() for n,s in [(12,'one problem'),(13,'frustrating'),(14,'other problems')]):
            priority,severity,all_problems = 12,13,14
            layout = 'priority_then_severity_then_other_problems'
        elif all(s in q[n].lower() for n,s in [(12,'what problems'),(13,'one problem'),(14,'frustrating')]):
            priority,severity,all_problems = 13,14,12
            layout = 'all_problems_then_priority_then_severity'
        else:
            raise ValueError('Unexpected problem-question layout.')
        rows = list(reader)
    if not rows or any(None in r or any(v is None for v in r.values()) for r in rows):
        raise ValueError('Empty or malformed response rows.')
    if {r['data_label'].strip() for r in rows} != {'SYNTHETIC_TEST_DATA'}:
        raise ValueError('Only explicitly labelled synthetic test records are supported by this version.')
    return [{n:r[h].strip() for n,h in q.items()} for r in rows], layout, priority, severity, all_problems


def selections(value):
    return {v.strip() for v in value.split(',') if v.strip()}


def percentage(n, d):
    return round(100*n/d,2) if d else None


def distribution(counts, denominator, options, multi=False):
    return {'denominator':denominator, 'multiple_responses_allowed':multi,
            'categories':[{'category':o,'count':counts[o], 'percent':percentage(counts[o],denominator)} for o in options]}


def validated_survey(path):
    rows, layout, priority, severity, all_problems = read_survey(path)
    eligible = [r for r in rows if r[1]=='Yes, I consent' and r[2]=='Yes']
    declined = sum(r[1]=='No' for r in rows)
    ineligible = sum(r[1]=='Yes, I consent' and r[2]=='No' for r in rows)
    codes = Counter(r[3].casefold() for r in eligible if re.fullmatch(r'[A-Za-z0-9]{8}',r[3]))
    holds = Counter(); usable=[]
    for r in eligible:
        reasons=set()
        if not re.fullmatch(r'[A-Za-z0-9]{8}',r[3]): reasons.add('invalid_withdrawal_code')
        elif codes[r[3].casefold()]>1: reasons.add('shared_withdrawal_code')
        for n,opts in SINGLE.items():
            if n in (22,23) and not r[n]: continue
            if r[n] not in opts: reasons.add(f'invalid_or_missing_Q{n}')
        for n,opts in MULTI.items():
            sel=selections(r[n])
            if not sel or not sel.issubset(opts): reasons.add(f'invalid_or_missing_Q{n}')
        if r[11]=='Yes':
            other=selections(r[all_problems])
            if r[priority] not in PROBLEMS or r[severity] not in SEVERITY or not other.issubset(PROBLEMS):
                reasons.add('invalid_problem_detail')
            if layout=='all_problems_then_priority_then_severity' and r[priority] not in other:
                reasons.add('priority_not_in_reported_problems')
        elif r[11]=='No' and any(r[i] for i in (12,13,14)):
            reasons.add('unexpected_problem_detail')
        if reasons: holds.update(reasons)
        else: usable.append(r)
    return rows, layout, priority, severity, all_problems, eligible, declined, ineligible, codes, holds, usable


def analyze(path):
    rows, layout, priority, severity, all_problems, eligible, declined, ineligible, codes, holds, usable = validated_survey(path)
    n=len(usable)
    affected=[r for r in usable if r[11]=='Yes']
    m=len(affected)
    any_problems=Counter(p for r in affected for p in selections(r[all_problems]) | {r[priority]})
    primary=Counter(r[priority] for r in affected)
    switching=[r for r in usable if r[18]!=SINGLE[18][-1]]
    likely=sum(r[18] in SINGLE[18][3:5] for r in switching)
    tables={}
    for key,qnum in [('purchase_frequency',4),('most_recent_brand',6),('most_recent_product',7),('purchase_driver',9),('price_band',10),('satisfaction',17),('switching_intention',18),('promotion',19),('language',21),('age_band',22),('city_tier',23)]:
        opts=SINGLE[qnum]+(('Not answered',) if qnum in (22,23) else ())
        tables[key]=distribution(Counter(r[qnum] or 'Not answered' for r in usable),n,opts)
    for key,qnum in [('usual_product_types',5),('purchase_channels',8),('discovery_channels',20)]:
        tables[key]=distribution(Counter(v for r in usable for v in selections(r[qnum])),n,MULTI[qnum],True)
    tables['all_reported_problems']=distribution(any_problems,n,PROBLEMS,True)
    tables['most_bothersome_problem']=distribution(primary,m,PROBLEMS)
    tables['frustration']=distribution(Counter(r[severity] for r in affected),m,SEVERITY)
    return {
        'dataset_type':'SYNTHETIC_TEST_DATA', 'question_layout':layout,
        'quality':{'submissions':len(rows),'declined_consent':declined,'consented_but_ineligible':ineligible,
                   'unresolved_consent_or_eligibility':len(rows)-declined-ineligible-len(eligible),
                   'eligible':len(eligible),'held_for_review':len(eligible)-n,
                   'shared_withdrawal_code_groups':sum(c>1 for c in codes.values()),
                   'hold_reasons_may_overlap':dict(sorted(holds.items())), 'usable_after_structured_validation':n},
        'metrics':{'problem_count':m,'no_problem_count':n-m,'problem_rate_percent':percentage(m,n),
                   'mean_satisfaction_1_to_5':round(sum(int(r[17]) for r in usable)/n,2) if n else None,
                   'switching_likely_or_very_likely_count':likely,'switching_applicable_denominator':len(switching),
                   'switching_likely_or_very_likely_percent':percentage(likely,len(switching)),
                   'experience_texts_pending_manual_labelling':sum(bool(r[15]) for r in usable),
                   'improvement_texts_pending_manual_labelling':sum(bool(r[16]) for r in usable)},
        'distributions':tables,
        'limitations':['Synthetic test responses, not observed consumer behaviour.',
                       'Shared withdrawal codes are held, not automatically declared duplicate people.',
                       'Multiple-selection percentages can sum above 100%.',
                       'Problem prevalence uses all usable respondents; severity and top problem use only those reporting a problem.',
                       'Switching intention is self-report within the simulated survey, not actual behaviour.',
                       'No free-text labels were inferred; no AI or network calls.',
                       'Other-answer formats outside the known synthetic options require manual review.',
                       'This version deliberately refuses real primary research; do not relabel genuine or synthetic rows to bypass provenance checks.']
    }


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('csv_file',type=Path)
    args=p.parse_args()
    try:
        print(json.dumps(analyze(args.csv_file),ensure_ascii=False,indent=2))
    except (OSError,UnicodeError,csv.Error,ValueError):
        raise SystemExit('Analytics stopped: file access, schema or synthetic provenance validation failed. No aggregate report generated.') from None
