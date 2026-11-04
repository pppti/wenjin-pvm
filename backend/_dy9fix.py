# -*- coding: utf-8 -*-
import urllib.request, json, time, io
BASE = 'http://localhost:3000/api'
out = io.open('_dy9fix.txt', 'w', encoding='utf-8')
def req(path, method='GET', body=None, token=None):
    url = BASE + path
    data = json.dumps(body).encode('utf-8') if body is not None else None
    r = urllib.request.Request(url, data=data, method=method)
    r.add_header('Content-Type', 'application/json')
    if token: r.add_header('Authorization', 'Bearer ' + token)
    try:
        with urllib.request.urlopen(r, timeout=60) as resp:
            return json.loads(resp.read().decode('utf-8'))
    except urllib.error.HTTPError as e:
        return {'_http_error': e.code, '_body': e.read().decode('utf-8', 'replace')}
token = None
for i in range(30):
    try:
        r = req('/auth/login', 'POST', {'username':'admin','password':'admin123'})
        if '_http_error' not in r: break
    except Exception: pass
    time.sleep(1)
token = (r.get('data') or {}).get('accessToken') or r.get('accessToken')

# 1. 把批次 76（抖店202609.csv）改成正式入账并重解析
r = req('/uploads/76/reclassify', 'POST', {'computeStatus': 'formal'}, token)
out.write('reclassify 76 formal -> %s\n' % json.dumps(r, ensure_ascii=False))

# 2. 重新确认 抖音9月 = 2423.27 / 0
r2 = req('/summary/reconciliations/3?month=2026-09', 'PUT',
         {'revenue': 2423.27, 'refund': 0.0, 'adjustReason': '动账金额口径：抖音结算按净额入账（佣金/推广费已在结算内扣除），重新确认与总账一致'}, token)
out.write('reconfirm 抖音9月 -> %s\n' % json.dumps(r2, ensure_ascii=False))
out.close()
print('done')
