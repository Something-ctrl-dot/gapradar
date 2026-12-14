#!/usr/bin/env python3
"""Offline manual labelling for the explicitly synthetic survey fixture only."""
import argparse
import hashlib
import importlib.util
import json
import os
import sys
import tempfile
from collections import Counter
from pathlib import Path

sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location('research_analytics', Path(__file__).with_name('research-analytics.py'))
analytics = importlib.util.module_from_spec(spec)
spec.loader.exec_module(analytics)

VERSION = 1
OPTIONS = {
    'sentiment': ('Positive', 'Negative', 'Mixed', 'Neutral', 'Unclear'),
    'theme': ('Price', 'Taste', 'Quantity', 'Packaging', 'Freshness', 'Availability',
              'Nutrition information', 'Ingredients', 'Texture', 'Pack size', 'Convenience',
              'Other', 'No clear theme'),
    'unmet_need': ('Yes', 'No', 'Unclear'),
}
KINDS = {15: 'experience', 16: 'improvement'}


def cohort(path):
    # Bind progress to exact file bytes. Refuse a file changed while being read.
    path = Path(path)
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    usable = analytics.validated_survey(path)[-1]
    if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError('CSV changed during validation.')
    items = []
    for index, row in enumerate(usable, 1):
        for q, kind in KINDS.items():
            if row[q]:
                items.append({'id': f'{index}-{q}', 'kind': kind, 'text': row[q]})
    return digest, items


def state_path(digest):
    return Path.home() / '.gapradar-survey-labels' / f'{digest}.json'


def valid_label(label):
    return (isinstance(label, dict) and set(label) == set(OPTIONS)
            and all(label[k] in opts for k, opts in OPTIONS.items()))


def load_state(path, digest, items):
    if not path.exists():
        return {}
    obj = json.loads(path.read_text(encoding='utf-8'))
    if not isinstance(obj, dict) or set(obj) != {'version','dataset_type','fingerprint','labels'}:
        raise ValueError('Invalid progress file.')
    labels = obj['labels']
    if (obj['version'] != VERSION or obj['dataset_type'] != 'SYNTHETIC_TEST_DATA'
            or obj['fingerprint'] != digest or not isinstance(labels, dict)
            or not set(labels).issubset({item['id'] for item in items})
            or not all(valid_label(label) for label in labels.values())):
        raise ValueError('Progress file does not match this dataset or label schema.')
    return labels


def atomic_json(path, obj):
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    fd, name = tempfile.mkstemp(prefix='.survey-', dir=path.parent)
    try:
        with os.fdopen(fd, 'w', encoding='utf-8') as f:
            json.dump(obj, f, ensure_ascii=False, indent=2)
            f.write('\n')
            f.flush()
            os.fsync(f.fileno())
        os.replace(name, path)
    finally:
        if os.path.exists(name):
            os.unlink(name)


def save_state(path, digest, labels):
    atomic_json(path, {'version': VERSION, 'dataset_type': 'SYNTHETIC_TEST_DATA',
                       'fingerprint': digest, 'labels': labels})


def aggregate(items, labels):
    groups = {}
    for kind in KINDS.values():
        subset = [item for item in items if item['kind'] == kind]
        assigned = [labels[item['id']] for item in subset if item['id'] in labels]
        n = len(assigned)
        distributions = {}
        for key, opts in OPTIONS.items():
            counts = Counter(label[key] for label in assigned)
            distributions[key] = analytics.distribution(counts, n, opts)
        groups[kind] = {'total_answers': len(subset), 'labelled_answers': n,
                        'pending_answers': len(subset)-n, 'coverage_percent': analytics.percentage(n, len(subset)),
                        'distributions': distributions}
    return {'dataset_type':'SYNTHETIC_TEST_DATA', 'method':'MANUAL_SINGLE_PRIMARY_THEME',
            'total_answers':len(items), 'labelled_answers':len(labels),
            'pending_answers':len(items)-len(labels),
            'coverage_percent':analytics.percentage(len(labels),len(items)), 'groups':groups,
            'limitations':['Synthetic test data only; not actual consumer research.',
                           'Unit is a written answer, not a distinct respondent.',
                           'One primary theme per answer; manual judgements are subjective.',
                           'Distributions use labelled answers only; pending answers excluded.',
                           'Partial labelling may be biased; no AI or network calls.']}


def show_status(items, labels):
    report = aggregate(items, labels)
    print(f"Manual labels: {report['labelled_answers']}/{report['total_answers']}")
    for kind, group in report['groups'].items():
        print(f"  {kind}: {group['labelled_answers']}/{group['total_answers']}")


def safe_text(text):
    return ''.join(c if c.isprintable() or c == '\n' else ' ' for c in text)


def choose(key):
    opts = OPTIONS[key]
    print(key.replace('_',' ').capitalize()+':')
    for i, opt in enumerate(opts, 1):
        print(f'  {i}. {opt}')
    while True:
        value = input('Number, s=skip, q=quit: ').strip().lower()
        if value in ('s','q'):
            return value, None
        if value.isascii() and value.isdecimal() and len(value) <= 2 and 1 <= int(value) <= len(opts):
            return 'ok', opts[int(value)-1]
        print('Invalid choice; try again.')


def label_items(items, labels, path, digest, edit=None):
    if edit is not None and not 1 <= edit <= len(items):
        raise ValueError('Answer number outside dataset range.')
    for i, item in enumerate(items,1):
        if edit is not None and i != edit:
            continue
        if edit is None and item['id'] in labels:
            continue
        print(f"\nAnswer {i}/{len(items)} — {item['kind']} (synthetic)")
        print(safe_text(item['text']))
        if item['id'] in labels:
            print('Current label:', json.dumps(labels[item['id']], ensure_ascii=False))
        candidate = {}
        for key in OPTIONS:
            action, value = choose(key)
            if action != 'ok':
                break
            candidate[key] = value
        if action == 'q':
            break
        if action == 's':
            continue
        # Save all three choices together; no partial label is committed.
        updated = dict(labels)
        updated[item['id']] = candidate
        save_state(path, digest, updated)
        labels.update(updated)
        print('Saved.')
    show_status(items, labels)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('csv_file', type=Path)
    p.add_argument('action', choices=('status','label','edit','export'))
    p.add_argument('--answer', type=int, help='Answer number for edit')
    args = p.parse_args()
    if (args.action == 'edit') != (args.answer is not None):
        p.error('Use --answer N only with edit.')
    try:
        digest, items = cohort(args.csv_file)
        path = state_path(digest)
        labels = load_state(path, digest, items)
        print('SYNTHETIC TEST DATA ONLY — no AI or network calls.')
        if args.action == 'status':
            show_status(items, labels)
        elif args.action in ('label','edit'):
            print('Choose one primary theme. Unmet need = explicit unresolved need; use Unclear if uncertain.')
            try:
                label_items(items, labels, path, digest, args.answer)
            except (EOFError, KeyboardInterrupt):
                print('\nStopped. Previously saved complete labels remain.')
                show_status(items, labels)
        else:
            # Never export raw text, withdrawal codes, timestamps, item IDs or file fingerprint.
            output = path.with_name(f'{digest}-aggregate.json')
            atomic_json(output, aggregate(items, labels))
            print('Aggregate export:', output)
            show_status(items, labels)
    except (OSError, UnicodeError, ValueError, TypeError, analytics.csv.Error):
        raise SystemExit('Stopped: CSV provenance, schema, progress integrity or file access failed. No raw answers printed by this diagnostic.') from None


if __name__ == '__main__':
    main()
