import re, sys

def skip_braces(s, i):
    # s[i] == '{' ; return index after matching '}'
    depth = 0
    n = len(s)
    while i < n:
        c = s[i]
        if c in '"\'`':
            q = c
            i += 1
            while i < n and s[i] != q:
                if s[i] == '\\':
                    i += 1
                i += 1
        elif c == '{':
            depth += 1
        elif c == '}':
            depth -= 1
            if depth == 0:
                return i + 1
        i += 1
    return i

def parse_tag(s, start):
    # s[start] == '<'. returns (end_index, tagname, attrs list of (name, valuetext or None, raw)), or None
    m = re.match(r'<([A-Za-z][\w:.-]*)', s[start:])
    if not m:
        return None
    name = m.group(1)
    i = start + m.end()
    attrs = []
    n = len(s)
    while i < n:
        while i < n and s[i] in ' \t\r\n':
            i += 1
        if i >= n:
            return None
        if s[i] == '>':
            return (i + 1, name, attrs, False)
        if s[i] == '/' and s[i + 1] == '>':
            return (i + 2, name, attrs, True)
        if s[i] == '{':
            j = skip_braces(s, i)
            attrs.append((None, None, s[i:j], i, j))
            i = j
            continue
        m2 = re.match(r'[^\s=>/{}"\']+', s[i:])
        if not m2:
            return None
        an = m2.group(0)
        j = i + m2.end()
        val = None
        if j < n and s[j] == '=':
            j += 1
            if s[j] == '"' or s[j] == "'":
                q = s[j]
                k = j + 1
                while k < n and s[k] != q:
                    if s[k] == '{':
                        k = skip_braces(s, k)
                        continue
                    k += 1
                val = s[j:k + 1]
                j = k + 1
            elif s[j] == '{':
                k = skip_braces(s, j)
                val = s[j:k]
                j = k
            else:
                m3 = re.match(r'[^\s>]+', s[j:])
                val = m3.group(0)
                j += m3.end()
        attrs.append((an, val, s[i:j], i, j))
        i = j
    return None

def conv_class_value(val):
    # val: '"a b {expr}"' or '{expr}' or None -> JS expression string
    if val is None:
        return None
    if val.startswith('{'):
        return val[1:-1]
    inner = val[1:-1]
    if '{' not in inner:
        return json_str(inner)
    # template literal
    out = []
    i = 0
    while i < len(inner):
        if inner[i] == '{':
            j = skip_braces(inner, i)
            out.append('${' + inner[i + 1:j - 1] + '}')
            i = j
        else:
            ch = inner[i]
            if ch in '`\\':
                out.append('\\' + ch)
            else:
                out.append(ch)
            i += 1
    return '`' + ''.join(out) + '`'

def json_str(x):
    return "'" + x.replace("\\", "\\\\").replace("'", "\\'") + "'"

def process(src):
    # markup ranges: exclude script/style blocks
    blocked = []
    for m in re.finditer(r'<(script|style)\b[\s\S]*?</\1>', src):
        blocked.append((m.start(), m.end()))
    def in_blocked(p):
        return any(a <= p < b for a, b in blocked)
    out = []
    i = 0
    n = len(src)
    last = 0
    count = 0
    while True:
        j = src.find('<', i)
        if j < 0:
            break
        if in_blocked(j):
            # jump to end of block
            for a, b in blocked:
                if a <= j < b:
                    i = b
                    break
            continue
        t = parse_tag(src, j)
        if not t:
            i = j + 1
            continue
        end, name, attrs, selfclose = t
        has_dir = any(a[0] and a[0].startswith('class:') for a in attrs)
        if has_dir:
            class_attr = next((a for a in attrs if a[0] == 'class'), None)
            dirs = [a for a in attrs if a[0] and a[0].startswith('class:')]
            parts = []
            if class_attr:
                parts.append(conv_class_value(class_attr[1]))
            obj = []
            for d in dirs:
                cname = d[0][6:]
                expr = d[1][1:-1] if d[1] else cname
                if re.match(r'^[A-Za-z_$][\w$]*$', cname):
                    obj.append(f'{cname}: {expr}')
                else:
                    obj.append(f"'{cname}': {expr}")
            parts.append('{ ' + ', '.join(obj) + ' }')
            newattr = 'class={[' + ', '.join(parts) + ']}'
            # rebuild tag text
            pieces = []
            placed = False
            pos = j + 1 + len(name)
            tagtxt = src[j:end]
            # rebuild by replacing spans
            res = src[j:j + 1 + len(name)]
            cur = pos
            for a in attrs:
                an, av, raw, s0, e0 = a
                res += src[cur:s0]
                if an == 'class':
                    res += newattr
                    placed = True
                elif an and an.startswith('class:'):
                    # drop (and preceding whitespace already appended; trim)
                    res = res.rstrip(' ')
                    res += ''
                else:
                    res += raw
                cur = e0
            res += src[cur:end]
            if not placed:
                # insert new class attr before closing
                if res.endswith('/>'):
                    res = res[:-2].rstrip() + ' ' + newattr + ' />'
                else:
                    res = res[:-1].rstrip() + ' ' + newattr + '>'
            out.append(src[last:j])
            out.append(res)
            last = end
            count += 1
        i = end
    out.append(src[last:])
    return ''.join(out), count

if __name__ == '__main__':
    for f in sys.argv[1:]:
        s = open(f).read()
        r, c = process(s)
        if c:
            open(f, 'w').write(r)
        print(f, c)
