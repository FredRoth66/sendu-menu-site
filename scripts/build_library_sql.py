"""Turn the seed lists in supabase/seed/ into SQL upserts.  python3 scripts/build_library_sql.py ingredients|drinks"""
import re, sys
q = lambda s: "'" + s.replace("'", "''") + "'"
arr = lambda xs: "'{}'" if not xs else "array[" + ",".join(q(x) for x in xs) + "]"
key = lambda n: re.sub(r'[^a-z0-9]+', '', n.lower())
split = lambda s: [x.strip() for x in s.split(',') if x.strip()]

def rows(path, width):
    seen = set()
    for line in open(path, encoding='utf-8'):
        line = line.strip()
        if not line or line.startswith('#'): continue
        p = [x.strip() for x in line.split('|')] + [''] * width
        k = key(p[0]); assert k not in seen, p[0]; seen.add(k)
        yield p[:width]

def ingredients():
    KINDS = {'protein','cheese','produce','bread','crust','sauce','dressing','condiment','seasoning','topping','side'}
    ALL = {'milk','egg','fish','shellfish','tree_nut','peanut','wheat','soy','sesame'}
    out = []
    for n, k, al, co, d, ali in rows('supabase/seed/ingredient_library.txt', 6):
        assert k in KINDS and set(split(al)) <= ALL and d in ('', 'vegan', 'vegetarian'), n
        out.append(f"  ({q(n)}, {q(k)}, {arr(split(al))}, {arr(split(co))}, {q(d) if d else 'null'}, {arr(split(ali))}, true)")
    return ("insert into public.ingredient_library (name, kind, allergens, contains, diet, aliases, verified) values\n"
            + ",\n".join(out) + "\non conflict (name_key) do update set kind = excluded.kind, allergens = excluded.allergens,\n"
            "  contains = excluded.contains, diet = excluded.diet, aliases = excluded.aliases, verified = true;\n"), len(out)

def drinks():
    CATS = {'beer','seltzer','wine','whiskey','tequila','vodka','rum','gin','liqueur','cocktail','na'}
    out = []
    for n, c, st, mk, org in rows('supabase/seed/drink_library.txt', 5):
        assert c in CATS, n
        out.append(f"  ({q(n)}, {q(c)}, {q(st) if st else 'null'}, {q(mk) if mk else 'null'}, {q(org) if org else 'null'}, true)")
    return ("insert into public.drink_library (name, category, style, maker, origin, verified) values\n"
            + ",\n".join(out) + "\non conflict (name_key) do update set category = excluded.category, style = excluded.style,\n"
            "  maker = excluded.maker, origin = excluded.origin, verified = true;\n"), len(out)

UNITS = r'oz|dash|dashes|drops?|tsp|tbsp|barspoon|cups?|pinch|leaves|pieces?|scoops?'
METHODS = {'build','shake','stir','blend','muddle','layer','bomb','pour'}

def parse_ingredient(t):
    """'2 oz Gin' -> {amount: 2, unit: 'oz', item: 'Gin'}; 'top Club soda' -> {unit: 'top', item: ...}."""
    t = t.strip()
    m = re.match(r'^(top|splash|float|rinse)\s+(.+)$', t, re.I)
    if m: return {'unit': m[1].lower(), 'item': m[2]}
    m = re.match(r'^(\d+(?:\.\d+)?)\s+(?:(' + UNITS + r')\s+)?(.+)$', t, re.I)
    assert m, t
    d = {'amount': float(m[1]) if '.' in m[1] else int(m[1]), 'item': m[3]}
    if m[2]: d['unit'] = m[2].lower()
    return d

def recipes():
    import json
    lib, rec = [], []
    for n, st, gl, me, ice, ga, ing, steps in rows('supabase/seed/drink_recipes.txt', 8):
        assert me in METHODS and gl and ing and steps, n
        cat = 'na' if st == 'Zero proof' else 'cocktail'
        lib.append(f"  ({q(n)}, {q(cat)}, {q(st)}, 'House', true)")
        items = json.dumps([parse_ingredient(x) for x in ing.split(';') if x.strip()], ensure_ascii=False)
        rec.append(f"  ({q(key(n))}, {q(gl)}, {q(me)}, {q(ice) if ice and ice != 'None' else 'null'}, "
                   f"{q(ga) if ga else 'null'}, {q(items)}::jsonb, {q(steps)})")
    return ("insert into public.drink_library (name, category, style, maker, verified) values\n" + ",\n".join(lib)
            + "\non conflict (name_key) do nothing;\n\n"
            "insert into public.drink_recipes (drink_id, source, glass, method, ice, garnish, ingredients, steps, verified)\n"
            "select d.id, 'sendu', v.glass, v.method, v.ice, v.garnish, v.ingredients, v.steps, true\n"
            "from (values\n" + ",\n".join(rec) + "\n) as v(k, glass, method, ice, garnish, ingredients, steps)\n"
            "join public.drink_library d on d.name_key = v.k\n"
            "on conflict (drink_id, source) do update set glass = excluded.glass, method = excluded.method, ice = excluded.ice,\n"
            "  garnish = excluded.garnish, ingredients = excluded.ingredients, steps = excluded.steps, verified = true;\n"), len(rec)

if __name__ == '__main__':
    sql, n = {'ingredients': ingredients, 'drinks': drinks, 'recipes': recipes}[sys.argv[1]]()
    sys.stdout.write(sql); print(f"-- {n} rows", file=sys.stderr)
