"""修改使用者角色（用來設定第一個系統管理員；之後主辦人由管理員在網頁上新增）

用法（在專案根目錄執行）：
    python scripts/set_role.py 郁閎              → 設成主辦人
    python scripts/set_role.py 郁閎 admin        → 設成系統管理員（可以新增／取消主辦人）
    python scripts/set_role.py 郁閎 user         → 改回一般使用者
    python scripts/set_role.py                   → 列出所有使用者和角色
"""
import sqlite3
import sys

ROLES = {"user", "organizer", "admin"}

db = sqlite3.connect("checkin.db")

if len(sys.argv) < 2:
    for name, role, uid in db.execute("SELECT display_name, role, user_id FROM users"):
        print(f"{name:<10} {role:<10} {uid[:10]}")
    sys.exit()

name = sys.argv[1]
role = sys.argv[2] if len(sys.argv) > 2 else "organizer"
if role not in ROLES:
    sys.exit(f"角色只能是：{', '.join(sorted(ROLES))}")

n = db.execute("UPDATE users SET role = ? WHERE display_name = ?", (role, name)).rowcount
db.commit()
print(f"已把「{name}」改成 {role}（{n} 筆）" if n else f"找不到名字是「{name}」的使用者，先執行不加參數的指令看看名單")
