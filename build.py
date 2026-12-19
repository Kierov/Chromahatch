# Concatenates src/ sections into index.html: one IIFE for the page, one for the worker (embedded as a string).
import json, sys
MAIN = json.load(open('order.json'))
WORKER = [p for p in MAIN if p.split('/')[-1] in ('core.js', 'field.js', 'bezier.js', 'stream.js') or p.endswith('compose.js') or p.endswith('pipeline.js')] + ['src/worker.js']
def iife(files):
    out = ['(() => {']
    for f in files:
        out.append('  // js/' + f[4:]); out.append(open(f).read().rstrip('\n'))
    out.append('})();'); return '\n'.join(out) + '\n'
html = open('shell_head.html').read() + '\nvar __WORKER_SRC__ = ' + json.dumps(iife(WORKER)) + ';\n' + iife(MAIN) + open('shell_tail.html').read()
open(sys.argv[1] if len(sys.argv) > 1 else 'out/index.html', 'w').write(html)

