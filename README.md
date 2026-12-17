# Lumo World Model · 挂杯推演工作台

[打开交互演示](https://vlasu19.github.io/lumo-worldmodel-demo/)

在右上角选择记录，点击轮次回看三视角预测、Grid 控制视频与 Value 评分。页面按需读取 [Hugging Face Space](https://huggingface.co/spaces/Vlasu019/Lumo-WorldModel) 已公开的历史记录。

未连接本地服务时仅展示历史推演。评分是模型对任务进度的估计，不能据此确认机器人是否完成任务。

## 实时推演

在已配置模型的服务器上进入 planning_dashboard，运行 `bash start_github.sh`。在浏览器所在电脑上通过 SSH 把本机 127.0.0.1:8768 转发至服务器 127.0.0.1:8768。打开演示链接，允许浏览器访问本地网络。也可直接[进入回放](https://vlasu19.github.io/lumo-worldmodel-demo/#history)。

连接后可以操作本地推演。只向可信操作者提供隧道，勿将端口开放至公网。使用完毕后关闭隧道。
