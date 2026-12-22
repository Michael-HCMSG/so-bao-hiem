# Đổi file PDF danh sách của Bảo Việt thành dữ liệu cho app. Chạy trên GitHub Actions.
import json, re, sys, pdfplumber

SOURCE = 'https://baovietonline.com.vn/uploads/docs/He-thong-bao-lanh-BHBV.pdf'
clean = lambda s: ' '.join((s or '').split())

def main(pdf, out):
    items, updated = [], ''
    with pdfplumber.open(pdf) as doc:
        m = re.search(r'Cập nhật ngày\s*(\d{1,2})/(\d{1,2})/(\d{4})', doc.pages[0].extract_text() or '')
        if m:
            updated = f'{m[3]}-{int(m[2]):02d}-{int(m[1]):02d}'
        for page in doc.pages:
            for table in page.extract_tables():
                for r in table:
                    if len(r) != 13 or not clean(r[0]).isdigit():
                        continue
                    items.append({'no': int(r[0]), 'area': clean(r[1]), 'name': clean(r[3]), 'public': bool(clean(r[4])),
                                  'address': clean(r[5]), 'phone': [clean(x) for x in (r[6] or '').split('\n') if clean(x)],
                                  'in': bool(clean(r[7])), 'out': bool(clean(r[8])), 'dental': bool(clean(r[9])),
                                  'hours': clean(r[10]), 'insurance': clean(r[11]), 'note': clean(r[12])})
    # Bảng đổi mẫu thì dừng, giữ nguyên danh sách cũ thay vì lưu dữ liệu sai.
    if len(items) < 100 or [i['no'] for i in items] != list(range(1, len(items) + 1)):
        sys.exit(f'Không đọc đúng bảng ({len(items)} dòng). Giữ danh sách cũ.')
    with open(out, 'w', encoding='utf-8') as f:
        json.dump({'updated': updated, 'source': SOURCE, 'items': items}, f, ensure_ascii=False, indent=1)
    print(len(items), 'cơ sở, cập nhật', updated)

main(sys.argv[1], sys.argv[2])
