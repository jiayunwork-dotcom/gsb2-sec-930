# 暗房双钟

相纸和胶卷各有一个计时器，可以同时开。点「水洗」可另看水洗提示。`npm ci` 后 `npm run dev` 本地使用，`npm test` 检查计时规则。`npm run build` 制作静态站，`npm run preview` 预览，发布时整份同步 dist。源码、录音资料和调试映射只供工作室使用。

录音师要为屏幕上出现的提示准备语音。每个 `[[小写英文或数字和连字符]]` 形式的提示码都独占一个普通字符串字面量，键名不含方括号。`npm run cues` 读生产脚本，输出 JSON 数组，key 是提示码，script 是相对 dist 的脚本名，source 和 line 是仓内路径和从 1 数的源码行（找不到时为 null）。调试构建可用 `npm run build -- --sourcemap`，不用于直接发布。

`npm run booth -- en` 给录音室出 orders/en.json；换成 fr 是法语。台词由录音师在 voices/语言.json 里维护，lines 按提示码给出台词，recorded 是这个语种已有录音的台词。工单为 JSON 数组，每项的 text 是要念的原文，uses 列使用它的提示（格式同 cues）。录音师可以在网站打包后单独调整台词，工作台上的源文件也可能已经开始下一版。
