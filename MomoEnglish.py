"""MomoEnglish 默写台 —— 入口文件。

运行方式（PyCharm 里直接右键 Run，或终端执行）：
    python MomoEnglish.py

技术栈：FastAPI + uvicorn + requests（依赖见 requirements.txt）。
它会启动本地服务并自动打开浏览器 http://127.0.0.1:8765/ ，接口文档在 /api/docs 。
墨墨开放 API 凭证读取同目录的 memo.json（不会上传、不会写进日志）。
"""
from momo.server import main

if __name__ == "__main__":
    main()
