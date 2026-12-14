# 经网关上云的设备（MQTT）

有些设备不接这台电脑的串口，而是接在一个网关上，网关把读数发到 MQTT 服务（阿里云微消息队列 MQTT 版）。
Runtime 在这里是**订阅方**：读数是网关推过来的，指令发到主题上、等网关回执。同一台设备可以有好几个订阅方（手机 APP、别的 Runtime），大家看到的是同一份数。

## 一份说明文件 = 一种设备

每种设备有一份 JSON 说明文件（微型反应釜的那份叫 `HT2000_Full_Config.json`），格式都一样，内容不同。
Runtime 照文件生成设备，不为每种设备写驱动：

| 文件里的 | 变成 |
|---|---|
| `meta.productKey`、`modelName`、`manufacturer` | 设备库里的一种设备，类型名 `Mqtt_<productKey>`，名字后面带「（MQTT）」 |
| `mqtt`（服务器、端口、groupId、instanceId、密钥） | 怎么连 MQTT 服务 |
| `mqttTopics`（`device/{deviceId}/data` 等） | 订哪些主题、指令发到哪 |
| `dataFields` | 读数（画布上能显示、流程里能当条件）；带 `options` 的显示成字 |
| `serviceCommands` | 指令；参数的范围、单位、小数位照文件，带选项的画成选项 |
| `alarmEvents` | 设备报的报警，进报警列表 |
| `display.groups` 里列的 | 主读数 |
| `modbus.offlineTimeoutMs` | 多久没消息算掉线（没写按 90 秒） |

`modbus.registerMap` / `writeMap` 是网关那头用的，Runtime 不看。

### 文件放哪

放在 Runtime 程序目录的 `MqttDevices` 文件夹里（`appsettings.json` 的 `Devices:MqttModelPath` 可以改），每份 `.json` 一种设备，Runtime 启动时读。
**文件里有 MQTT 服务的密钥，不进 git**（`.gitignore` 里写了）；每台电脑自己放一份。
读不了的文件只丢它自己，原因列在「没加载上的插件」里。

### 每台设备要填的

在设备面板的「连接设置」里：

- **设备编号**：网关上这台设备的编号（主题里的 `deviceId`）。不填连不上，会直接说。
- **指令超时**：发指令以后等回执最多等几秒（默认 10）。

## 怎么工作

- **读数**：订 `data` 主题，记住每个值最近一次的数。别人（手机 APP）改了设定值，网关会把新值报上来，这里跟着变，不区分是谁改的，也不报警。
  网关按自己的节奏报（文件里写的是 5 秒一次、变了就报），所以读数没有串口直连的那么快。
- **指令**：照 `serviceCommands` 里的标识和参数名发到 `command` 主题，带一个自己的 `commandId`；`command/reply` 主题上回 `"0"` 才算做成，回 `"1"` 或者超时这一步算失败（流程里就是这一步出错）。
  回执主题所有订阅方都收得到，只认自己发的 `commandId`。
  超出文件里写的范围的值**不发出去**。
- **在不在线**：MQTT 服务连着、网关没在 `online` 主题说离线、`offlineTimeoutMs` 之内收到过这台设备的消息。不在线时读数变成「没更新」，不拿旧值充数。
- **报警**：`alarm` 主题来的，一种报警一条（`error` 级是紧急，别的是警告）；文件里标成「正常」的那个类型来了算恢复。
- **MQTT 连接**：同一个服务只连一条，几台设备共用；断了自己重连（5 秒起，最长 1 分钟）。
  阿里云的登录：客户端 ID = `{groupId}@@@{clientIdPrefix}-{这台 Runtime 的名字}`，用户名 `Signature|{accessKey}|{instanceId}`，密码 = Base64(HMAC-SHA1(客户端 ID, secretKey))。
  **客户端 ID 不能和别的订阅方一样**（一样会互相踢下线）。「这台 Runtime 的名字」默认按电脑名算一个，`Devices:MqttClientName` 可以自己定。

## 模拟

设备设成模拟时不连外网：内存里起一个假网关（`MqttFakeGateway`），照同一份文件、同样的主题和消息格式报数、收指令、回执。
没有真设备也能把画布、流程、调试都走一遍。

## 和串口驱动的关系

MQTT 的「微型反应釜」和串口直连的「微型反应釜」是**两种设备类型**：指令不一样（MQTT 这边只有文件里那 15 条），流程不能直接互换。

## 还没在真设备上验过的

- 真连阿里云没试过（没有拿到可以测的设备编号和许可）。签名算法照阿里云文档写的，和 Python 另算的结果对过；本机起 MQTT 服务试过带签名登录、订阅、发布。
- 说明文件里的示例消息和 `serviceCommands` 有几处对不上（示例里的参数名 `targetSpeed` / `TargetTemperature`、`stopStir` 指令）。Runtime 照 `serviceCommands` 发；哪边对要问做网关的人。
- 网关对超范围的值、对没见过的指令实际怎么回，不知道。

## 代码在哪

`src/MaxChemical.Runtime.Core/Mqtt/`：`MqttProductModel`（读文件）、`MqttLink`（真连接 / 内存连接）、`MqttModelDevice`（设备）、`MqttFakeGateway`（假网关）。
设备库：`DevicePluginCatalog.LoadMqttModels`。报警：`AlarmService.OnDeviceReported`。测试：`tests/MaxChemical.Runtime.Tests/Mqtt/`（说明文件是换掉了服务器和密钥的一份）。
