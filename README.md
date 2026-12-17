# Lumo World Model · 挂杯推演工作台

[打开交互演示](https://vlasu19.github.io/lumo-worldmodel-demo/)

在右上角选择记录，点击轮次回看三视角预测、Grid 控制视频与 Value 评分。页面按需读取 [Hugging Face Space](https://huggingface.co/spaces/Vlasu019/Lumo-WorldModel) 已公开的历史记录。

未连接本地服务时仅展示历史推演。评分是模型对任务进度的估计，不能据此确认机器人是否完成任务。

## 实时推演

在已配置模型的服务器上进入 planning_dashboard，运行 `bash start_github.sh`。在浏览器所在电脑上通过 SSH 把本机 127.0.0.1:8768 转发至服务器 127.0.0.1:8768。打开演示链接，允许浏览器访问本地网络。也可直接[进入回放](https://vlasu19.github.io/lumo-worldmodel-demo/#history)。

连接后可以操作本地推演。只向可信操作者提供隧道，勿将端口开放至公网。使用完毕后关闭隧道。

## S1 真机

打开顶部的 [真机模式](https://vlasu19.github.io/lumo-worldmodel-demo/#s1) 开关即可切换到 S1。关闭开关将返回离线推演。切换页面不会停止运行中的任务，也不会执行机械臂动作。在工控机的 GitHub 部署包中运行 `bash deploy.sh check`，通过后运行 `bash deploy.sh start`。浏览器通过工控机回环地址 8769 管理只读观测任务。请只在可信的工控机上为本站开放本地网络权限。

可以选择手臂、设置采样并选择候选。选择动作后重新采集三视角和实测状态。此操作不会下发机器人运动指令。若要查看已独立配置的现场执行会话，请在工控机打开本地工作台，执行仍由工作站逐段确认。

### 工控机独立任务

使用新部署包的 headless 或 execute 命令启动任务。带 `--monitor` 时，打开「真机模式」可看实测画面、轮次和动作，切换下一轮是否使用 MVA。关闭网页不影响动作接收。独立任务的网页没有开始、提交、执行、暂停或停止动作的权限。执行会话的每段动作由现场人员在 Orin 交互终端单独确认。未使用 `--monitor` 时不需要网页。
