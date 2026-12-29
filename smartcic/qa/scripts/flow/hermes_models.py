"""印 qa profile 在 Hermes 模型選單裡看得到的模型（一行 JSON）：跟 Hermes 網頁、/model 同一份來源。
ai_models.mjs 叫這支，HERMES_HOME 要指到 qa profile。"""
import json

from hermes_cli.inventory import build_models_payload, load_picker_context

rows = build_models_payload(load_picker_context(), for_picker=True, probe_custom_providers=True)["providers"]
print(json.dumps([{"slug": r["slug"], "name": r.get("name") or r["slug"], "models": r.get("models") or []} for r in rows if r.get("authenticated", True)], ensure_ascii=False))
