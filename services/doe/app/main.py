"""DOE 服务入口。Runtime 通过 HTTP 调这里；这里不直接碰设备。

启动：uvicorn app.main:app --port 5090
"""
from fastapi import FastAPI

app = FastAPI(title="MaxChemic DOE")


@app.get("/health")
def health() -> dict:
    return {"ok": True}


# 下一步：
#   POST /experiments            建一个 DOE（变量、范围、目标），后面用 Ax 的 Client
#   POST /experiments/{id}/next  要下一组建议
#   POST /experiments/{id}/trials/{n}/result  填结果，模型重新拟合
