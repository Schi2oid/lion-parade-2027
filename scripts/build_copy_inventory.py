# -*- coding: utf-8 -*-
"""
生成《2027 攻城狮游园会 · 全站文案清单》：
  1) 网站文案总表.md      —— 分模块、分条目、可直接阅读与批注
  2) 网站文案审核表.xlsx  —— 可筛选、可填写修改建议与审核结论
数据只在 MODULES 中维护；渲染、编号、统计、校验均由脚本完成。
"""
from pathlib import Path
import re
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

ROOT = Path(__file__).resolve().parents[1]

# ---------------------------------------------------------------- 数据定义
# item: (位置, 原文, 备注)
MODULES = [
    {
        "code": "SITE",
        "title": "全站框架与导航",
        "intro": "所有页面共用的浏览器标题、顶部导航与站点标识，改动会影响全站。",
        "sections": [
            {
                "title": "浏览器标题与站点标识",
                "items": [
                    ("client/index.html:6", "2027 攻城狮游园会 · 信息科学技术学院新年晚会预热", "浏览器标签页标题，也是分享链接时的默认标题"),
                    ("client/src/components/Navbar.tsx:63", "攻城狮游园会", "左上角站点名，全站每页可见"),
                    ("client/src/components/Navbar.tsx:66", "2027 新年晚会预热", "中屏（md）徽章；小屏隐藏"),
                    ("client/src/components/Navbar.tsx:69", "信息科学技术学院 · 2027 新年晚会预热", "大屏（lg）徽章；中屏隐藏"),
                ],
            },
            {
                "title": "顶部导航（桌面全称 / 手机短名）",
                "items": [
                    ("client/src/components/Navbar.tsx:50", "首页", "桌面导航文案；手机端短名为「首页」"),
                    ("client/src/components/Navbar.tsx:51", "定制工坊", "桌面导航文案；手机端短名为「工坊」"),
                    ("client/src/components/Navbar.tsx:52", "新年猜歌", "桌面导航文案；手机端短名为「猜歌」"),
                    ("client/src/components/Navbar.tsx:53", "游园广场", "桌面导航文案；手机端短名为「广场」"),
                ],
            },
        ],
    },
    {
        "code": "HOME",
        "title": "首页",
        "intro": "首屏主视觉、六幕自动换装展示浮窗与底部快捷入口。首页文案决定活动第一印象。",
        "sections": [
            {
                "title": "主视觉与首屏入口",
                "items": [
                    ("client/src/pages/HomePage.tsx:787", "信息科学技术学院新年晚会", "主标题上方的眉标"),
                    ("client/src/pages/HomePage.tsx:790", "系列预热", "眉标右侧小印章"),
                    ("client/src/pages/HomePage.tsx:797", "2027", "巨型金属衬线年份"),
                    ("client/src/pages/HomePage.tsx:800", "攻城狮游园会", "全站主标题 H1"),
                    ("client/src/pages/HomePage.tsx:803", "✦ 春信寄未名  丁未启华章 ✦", "副标题胶囊；源码用两个 &nbsp; 控制间距（跨年主题句，海报/猜歌/盲盒复用了同一句）"),
                    ("client/src/pages/HomePage.tsx:809", "2027 新年晚会系列预热活动开启！定制你的专属 3D 攻城狮，写下新年祝福，共赴未名游园、同登晚会大屏。", "首屏导语（53 字，含标点）"),
                    ("client/src/pages/HomePage.tsx:826", "查收新年形象", "主按钮（金光渐变），跳转工坊盲盒模式"),
                    ("client/src/pages/HomePage.tsx:840", "直接去定制", "次按钮，跳转普通工坊"),
                    ("client/src/pages/HomePage.tsx:848", "新年猜歌", "次按钮，跳转 /guess-song"),
                    ("client/src/pages/HomePage.tsx:856", "游园广场", "次按钮，跳转 /plaza"),
                ],
            },
            {
                "title": "六幕自动换装浮窗",
                "items": [
                    ("client/src/pages/HomePage.tsx:60", "挑个新年头饰", "第 01 幕标题；底部进度条短名为「头饰」"),
                    ("client/src/pages/HomePage.tsx:98", "换上新春战袍", "第 02 幕标题；短名「战袍」"),
                    ("client/src/pages/HomePage.tsx:136", "切换心情表情", "第 03 幕标题；短名「表情」"),
                    ("client/src/pages/HomePage.tsx:171", "添件迎新年货", "第 04 幕标题；短名「手持」"),
                    ("client/src/pages/HomePage.tsx:206", "开启游园坐骑", "第 05 幕标题；短名「坐骑」"),
                    ("client/src/pages/HomePage.tsx:241", "2027 晚会大屏亮相", "第 06 幕标题；短名「上大屏」"),
                    ("client/src/pages/HomePage.tsx:463", "换装中 / 试穿中", "浮窗右上状态徽章：自动播放时「换装中」，鼠标悬停或手动点选后「试穿中」"),
                    ("client/src/pages/HomePage.tsx:647", "点击可实时试穿", "浮窗底部左侧说明"),
                    ("client/src/pages/HomePage.tsx:649", "去工坊，更多选项供你挑！", "浮窗底部 CTA，点击进入当前分类的工坊"),
                    ("client/src/pages/HomePage.tsx:247", "愿 2027 岁岁欢喜，万事胜意！", "第 06 幕大屏祝福示例（带中文引号展示）"),
                ],
            },
            {
                "title": "六幕选项文案（点击可试穿）",
                "items": [
                    ("client/src/pages/HomePage.tsx:69", "呆萌二进雉", "头饰；按钮短名「二进雉」，工坊中同名"),
                    ("client/src/pages/HomePage.tsx:77", "福运虎头帽", "头饰；按钮短名「虎头帽」"),
                    ("client/src/pages/HomePage.tsx:85", "金穗学士帽", "头饰；按钮短名「学士帽」"),
                    ("client/src/pages/HomePage.tsx:107", "星焰流光披风", "战袍；副文案「朱红鎏金」"),
                    ("client/src/pages/HomePage.tsx:115", "冬日国潮羽织", "战袍；副文案「绯红祥云」"),
                    ("client/src/pages/HomePage.tsx:123", "云朵毛绒斗篷", "战袍；副文案「柔暖香芋」"),
                    ("client/src/pages/HomePage.tsx:145", "眯眯笑", "表情；颜文字「> ◡ <」"),
                    ("client/src/pages/HomePage.tsx:152", "星星眼", "表情；颜文字「★ ◡ ★」"),
                    ("client/src/pages/HomePage.tsx:159", "炫彩墨镜", "表情；颜文字「⌐■_■」"),
                    ("client/src/pages/HomePage.tsx:180", "小灯笼", "手持；工坊中同名文案为「福字小灯笼」"),
                    ("client/src/pages/HomePage.tsx:187", "仙女棒", "手持；工坊中同名文案为「新年仙女棒」"),
                    ("client/src/pages/HomePage.tsx:194", "热拿铁", "手持；工坊中同名文案为「暖冬热拿铁」"),
                    ("client/src/pages/HomePage.tsx:215", "欢快小碎步", "坐骑；副文案「鎏金祥云环」"),
                    ("client/src/pages/HomePage.tsx:222", "筋斗祥云御风", "坐骑；副文案「新春星火阵」"),
                    ("client/src/pages/HomePage.tsx:229", "滑板酷炫巡游", "坐骑；副文案「极光双波纹」"),
                ],
            },
            {
                "title": "装饰文字",
                "items": [
                    ("client/src/pages/HomePage.tsx:660", "福", "左上角琉璃宫灯灯面字（桌面端显示）"),
                    ("client/src/pages/HomePage.tsx:664", "春", "右上角琉璃宫灯灯面字（桌面端显示）"),
                ],
            },
        ],
    },
    {
        "code": "QUIZ",
        "title": "盲盒问答弹窗",
        "intro": "首页「查收新年形象」与工坊「再来一次」打开的四步弹窗：3 道年度问答 + 昵称署名 + 出金动画。题目与选项文案集中在 avatarOptions.ts。",
        "sections": [
            {
                "title": "弹窗框架与流程文案",
                "items": [
                    ("client/src/components/BlindBoxModal.tsx:224", "2027 新年形象查收 · 1 / 4", "问答步骤顶部徽章，序号随步骤递增（1/4 → 3/4）"),
                    ("client/src/components/BlindBoxModal.tsx:318", "← 上一题", "第 2、3 题左下角返回"),
                    ("client/src/components/BlindBoxModal.tsx:333", "2027 新年形象查收 · 4 / 4", "昵称步骤徽章"),
                    ("client/src/components/BlindBoxModal.tsx:336", "第四幕 · 署名迎新", "昵称步骤右上小标题"),
                    ("client/src/components/BlindBoxModal.tsx:352", "已收集新年印记：", "昵称步骤的性格关键词前缀"),
                    ("client/src/components/BlindBoxModal.tsx:366", "最后一步 · 留下你的新年昵称", "昵称步骤主标题"),
                    ("client/src/components/BlindBoxModal.tsx:369", "你的昵称将与刚才的选择一起，共同决定专属装扮组合与新年祝福！", "昵称步骤说明（现有实现中昵称参与组合哈希，但不会展示在广场/海报）"),
                    ("client/src/components/BlindBoxModal.tsx:384", "输入你的名字或点右侧随机一个…", "昵称输入框占位提示"),
                    ("client/src/components/BlindBoxModal.tsx:393", "随机", "昵称随机按钮"),
                    ("client/src/components/BlindBoxModal.tsx:413", "← 返回改选", "返回第 3 题"),
                    ("client/src/components/BlindBoxModal.tsx:425", "开启金光 · 查收新年形象", "提交按钮，触发抽卡动画"),
                    ("client/src/components/BlindBoxModal.tsx:131", "请输入你的新年昵称", "昵称校验兜底提示（正常由 validateText 返回）"),
                    ("client/src/components/BlindBoxModal.tsx:211", "关闭新年形象测试弹窗", "关闭按钮 aria-label（读屏可见）"),
                    ("client/src/components/BlindBoxModal.tsx:161", "福", "弹窗左侧宫灯灯面字"),
                    ("client/src/components/BlindBoxModal.tsx:165", "运", "弹窗右侧宫灯灯面字"),
                ],
            },
            {
                "title": "出金动画文案",
                "items": [
                    ("client/src/components/BlindBoxModal.tsx:178", "春信寄未名 · 丁未启华章", "召唤阶段顶部徽章"),
                    ("client/src/components/BlindBoxModal.tsx:181", "正在召唤你的 2027 新年形象…", "召唤阶段主标题"),
                    ("client/src/components/BlindBoxModal.tsx:184", "信息科学技术学院新年晚会预热 · 专属星愿流星划破夜空", "召唤阶段副标题"),
                    ("client/src/components/BlindBoxModal.tsx:194", "金光降临", "出金徽章"),
                    ("client/src/components/BlindBoxModal.tsx:198", "专属 2027 攻城狮形象已解锁！", "出金主标题"),
                ],
            },
            {
                "title": "第 1 题 · 跨年这一刻（映射战袍）",
                "items": [
                    ("client/src/config/avatarOptions.ts:345", "第一幕 · 跨年这一刻", "步骤小标题"),
                    ("client/src/config/avatarOptions.ts:346", "零点钟声敲响时，你最想身处哪种新年氛围里？", "题干"),
                    ("client/src/config/avatarOptions.ts:351", "灯火沸腾的跨年现场", "描述：和全场一起大声倒数，把热爱点燃在新年第一秒；性格关键词：热烈的光"),
                    ("client/src/config/avatarOptions.ts:359", "流光溢彩的街头潮夜", "描述：街灯与烟火交织，和合拍的朋友自由奔赴热夜；性格关键词：自由灵魂"),
                    ("client/src/config/avatarOptions.ts:367", "暖灯微雪的冬夜漫步", "描述：裹紧暖意听远处钟声，享受温柔软萌的冬日浪漫；性格关键词：温柔年味"),
                    ("client/src/config/avatarOptions.ts:375", "星光流动的极光之夜", "描述：仰望璀璨夜空与城市灯海，许下独一无二的星愿；性格关键词：星海逐梦"),
                ],
            },
            {
                "title": "第 2 题 · 新岁第一愿（映射头饰）",
                "items": [
                    ("client/src/config/avatarOptions.ts:384", "第二幕 · 新岁第一愿", "步骤小标题"),
                    ("client/src/config/avatarOptions.ts:385", "如果 2027 送你一张开年好运签，你最想抽中哪一句？", "题干"),
                    ("client/src/config/avatarOptions.ts:390", "奇思妙想，灵感不停", "描述：每天都有可爱的新点子冒出来，世界永远有趣；性格关键词：灵感爆棚"),
                    ("client/src/config/avatarOptions.ts:398", "鸿运当头，福气满格", "描述：好运一路相随，惊喜和喜事接二连三来敲门；性格关键词：福运满满"),
                    ("client/src/config/avatarOptions.ts:406", "所愿皆成，步步生花", "描述：悄悄许下的每一个目标，今年都稳稳闪亮实现；性格关键词：万事顺意"),
                    ("client/src/config/avatarOptions.ts:414", "万物向新，元气出发", "描述：轻装告别旧年疲惫，以最新鲜的状态拥抱 2027；性格关键词：焕新向阳"),
                ],
            },
            {
                "title": "第 3 题 · 迎新好心情（映射手持 / 坐骑 / 表情）",
                "items": [
                    ("client/src/config/avatarOptions.ts:423", "第三幕 · 迎新好心情", "步骤小标题"),
                    ("client/src/config/avatarOptions.ts:424", "推开 2027 的大门，你此刻最像哪一种迎新节奏？", "题干"),
                    ("client/src/config/avatarOptions.ts:429", "自在追风，酷飒奔赴", "描述：乘着晚风一路向前，把新年的每一公里都逛出彩；性格关键词：追风少年"),
                    ("client/src/config/avatarOptions.ts:441", "满心欢喜，奇幻漫游", "描述：仿佛拥有魔法般的幸运加成，想去更高处看烟火；性格关键词：奇幻星途"),
                    ("client/src/config/avatarOptions.ts:453", "踏云而行，自在逍遥", "描述：卸下所有烦恼，悠然飘在软绵绵的好运云朵上；性格关键词：好运腾云"),
                    ("client/src/config/avatarOptions.ts:465", "欢呼热舞，快乐炸场", "描述：音乐响起就忍不住摇摆，和大家一起把新年嗨起来；性格关键词：派对焦点"),
                ],
            },
        ],
    },
    {
        "code": "WORK",
        "title": "定制工坊",
        "intro": "两步式编辑器：「1 换装造型」与「2 祝福与海报」。除选项名称（见「形象选项文案库」）外，本页文案集中在 WorkshopPage.tsx 与 PhotoCropper.tsx。",
        "sections": [
            {
                "title": "面板步骤与分类",
                "items": [
                    ("client/src/pages/WorkshopPage.tsx:631", "1. 换装造型", "左侧步骤切换按钮 1"),
                    ("client/src/pages/WorkshopPage.tsx:643", "2. 祝福与海报", "左侧步骤切换按钮 2"),
                    ("client/src/pages/WorkshopPage.tsx:93", "表情", "造型分类标签 1"),
                    ("client/src/pages/WorkshopPage.tsx:94", "头饰", "造型分类标签 2"),
                    ("client/src/pages/WorkshopPage.tsx:95", "战袍", "造型分类标签 3"),
                    ("client/src/pages/WorkshopPage.tsx:96", "坐骑", "造型分类标签 4"),
                    ("client/src/pages/WorkshopPage.tsx:97", "手持", "造型分类标签 5"),
                    ("client/src/pages/WorkshopPage.tsx:98", "光环", "造型分类标签 6"),
                    ("client/src/pages/WorkshopPage.tsx:704", "下一步：写新年祝福", "造型页底部按钮"),
                    ("client/src/pages/WorkshopPage.tsx:726", "撤销", "造型历史：回退上一步；无历史时禁用"),
                    ("client/src/pages/WorkshopPage.tsx:735", "恢复最初造型", "造型历史：回到进入工坊/盲盒开出的基线造型"),
                    ("client/src/pages/WorkshopPage.tsx:721", "换错了可以退回来", "造型历史按钮左侧提示"),
                ],
            },
            {
                "title": "昵称与祝福选择",
                "items": [
                    ("client/src/pages/WorkshopPage.tsx:717", "游园昵称", "昵称输入框标签"),
                    ("client/src/pages/WorkshopPage.tsx:729", "输入你的名字或新年昵称…", "昵称输入框占位提示（上限 16 字）"),
                    ("client/src/pages/WorkshopPage.tsx:735", "随机新年昵称", "随机按钮 title 提示"),
                    ("client/src/pages/WorkshopPage.tsx:739", "随机", "随机按钮文字（小屏仅显示图标）"),
                    ("client/src/pages/WorkshopPage.tsx:748", "2027 新年祝福 · 选词组句", "祝福模块标题"),
                    ("client/src/pages/WorkshopPage.tsx:756", "随机组合", "整句随机按钮"),
                    ("client/src/pages/WorkshopPage.tsx:767", "重选① 时间", "预览区点击某段的 title，实际随分段变化"),
                    ("client/src/pages/WorkshopPage.tsx:802", "只随机① 时间", "分段随机按钮 title，实际随分段变化"),
                    ("client/src/pages/WorkshopPage.tsx:67", "① 时间", "祝福第 1 段标签"),
                    ("client/src/pages/WorkshopPage.tsx:73", "② 人物", "祝福第 2 段标签"),
                    ("client/src/pages/WorkshopPage.tsx:79", "③ 祝福", "祝福第 3 段标签"),
                    ("client/src/pages/WorkshopPage.tsx:342", "已随机搭配一套新年造型！", "点「随机装扮」后的浮层提示"),
                    ("client/src/pages/WorkshopPage.tsx:580", "✨ {toastText}", "提示浮层前缀（自动 2.6 秒消失）"),
                ],
            },
            {
                "title": "照片上传与裁剪（PhotoCropper）",
                "items": [
                    ("client/src/components/PhotoCropper.tsx:186", "头像（选填）", "照片模块标题"),
                    ("client/src/components/PhotoCropper.tsx:188", "JPG / PNG · 5MB 内", "格式与大小说明"),
                    ("client/src/components/PhotoCropper.tsx:207", "上传头像（有机会同登晚会现场）", "上传按钮"),
                    ("client/src/components/PhotoCropper.tsx:223", "1:1 正方头像", "固定裁剪比例（已移除 4:3）"),
                    ("client/src/components/PhotoCropper.tsx:254", "重置裁剪位置", "重置按钮 title"),
                    ("client/src/components/PhotoCropper.tsx:257", "重置", "重置按钮文字"),
                    ("client/src/components/PhotoCropper.tsx:265", "移除", "移除照片按钮"),
                    ("client/src/components/PhotoCropper.tsx:308", "拖拽调整构图", "裁剪区下方提示"),
                    ("client/src/components/PhotoCropper.tsx:314", "提交的昵称与头像可能和你的小狮子一起出现在信息科学技术学院新年晚会现场，将你的祝福弹幕广播给大家！", "照片区隐私与上屏说明（与海报弹窗内同句）"),
                    ("client/src/components/PhotoCropper.tsx:285", "裁剪预览", "预览图 alt（读屏可见）"),
                    ("client/src/components/PhotoCropper.tsx:102", "仅支持 JPG / PNG 格式的图片", "格式错误提示"),
                    ("client/src/components/PhotoCropper.tsx:106", "图片大小不能超过 5MB", "超限错误提示"),
                    ("client/src/components/PhotoCropper.tsx:122", "图片解析失败，请换一张重试", "文件损坏提示"),
                    ("client/src/pages/WorkshopPage.tsx:908", "已保留你上次提交的照片，如需更换可重新上传", "修改形象时的回填提示"),
                ],
            },
            {
                "title": "视口快捷操作与出金横幅",
                "items": [
                    ("client/src/pages/WorkshopPage.tsx:593", "随机装扮", "3D 视口左下按钮：整套随机"),
                    ("client/src/pages/WorkshopPage.tsx:601", "再来一次", "3D 视口左下按钮：打开盲盒问答"),
                    ("client/src/pages/WorkshopPage.tsx:611", "重置视角", "3D 视口右下按钮"),
                    ("client/src/pages/WorkshopPage.tsx:568", "金光解锁 · {fortuneTag}", "盲盒出金后顶部横幅（如「金光解锁 · 鸿运满格」），4.2 秒消失"),
                ],
            },
            {
                "title": "提交按钮的四种状态",
                "items": [
                    ("client/src/pages/WorkshopPage.tsx:933", "生成海报 & 加入游园", "首次提交，空闲态"),
                    ("client/src/pages/WorkshopPage.tsx:932", "保存修改 & 重新生成海报", "已有形象，空闲态"),
                    ("client/src/pages/WorkshopPage.tsx:930", "正在生成新年海报...", "首次提交，处理中"),
                    ("client/src/pages/WorkshopPage.tsx:929", "正在保存修改并生成海报...", "再次提交，处理中"),
                    ("client/src/pages/WorkshopPage.tsx:377", "请输入你的游园昵称", "昵称校验兜底"),
                    ("client/src/pages/WorkshopPage.tsx:382", "请选择一句新年祝福", "祝福校验兜底"),
                    ("client/src/pages/WorkshopPage.tsx:400", "提交失败", "接口返回空错误时的兜底"),
                    ("client/src/pages/WorkshopPage.tsx:420", "海报生成失败，请重试", "Canvas 合成异常提示"),
                ],
            },
            {
                "title": "海报预览弹窗",
                "items": [
                    ("client/src/pages/WorkshopPage.tsx:983", "你的 2027 新年典藏海报已生成", "弹窗标题"),
                    ("client/src/pages/WorkshopPage.tsx:988", "已加入游园广场，保存贺岁海报分享给好友吧！", "首次提交说明"),
                    ("client/src/pages/WorkshopPage.tsx:987", "已更新你在游园广场的攻城狮，保存贺岁海报分享给好友吧！", "再次提交说明"),
                    ("client/src/pages/WorkshopPage.tsx:1002", "✨ 提交的昵称与头像可能和你的小狮子一起出现在信息科学技术学院新年晚会现场，将你的祝福弹幕广播给大家！", "仅在上传过照片时出现的说明条"),
                    ("client/src/pages/WorkshopPage.tsx:996", "关闭", "关闭按钮"),
                    ("client/src/pages/WorkshopPage.tsx:1021", "保存海报", "下载按钮"),
                    ("client/src/pages/WorkshopPage.tsx:1031", "去游园广场看看", "跳转广场按钮"),
                    ("client/src/pages/WorkshopPage.tsx:1009", "2027 攻城狮新年海报", "海报图 alt（读屏可见）"),
                ],
            },
        ],
    },
    {
        "code": "OPT",
        "title": "形象选项文案库",
        "intro": "工坊六个分类的全部名称与描述（label / tag），集中在 client/src/config/avatarOptions.ts。名称会同时出现在工坊按钮、海报标签与后台卡片中，改动会全站生效。",
        "sections": [
            {
                "title": "表情（6 款）",
                "items": [
                    ("client/src/config/avatarOptions.ts:55", "经典眯眯笑 > <", "描述：经典招牌笑脸"),
                    ("client/src/config/avatarOptions.ts:61", "星星期待眼 ★ ★", "描述：眼底闪烁新年星光"),
                    ("client/src/config/avatarOptions.ts:67", "酷盖炫彩墨镜", "描述：全能气场拉满登场"),
                    ("client/src/config/avatarOptions.ts:73", "俏皮眨眼 ;3", "描述：歪头吐舌萌度爆表"),
                    ("client/src/config/avatarOptions.ts:79", "温柔弯月眼 ^ ^", "描述：软萌治愈新年微笑"),
                    ("client/src/config/avatarOptions.ts:85", "惊喜哇塞 o_o", "描述：开出隐藏大奖的表情"),
                ],
            },
            {
                "title": "头饰（6 款）",
                "items": [
                    ("client/src/config/avatarOptions.ts:94", "呆萌二进雉", "描述：头顶灵感二进雉；首页浮窗短名「二进雉」"),
                    ("client/src/config/avatarOptions.ts:101", "福运虎头帽", "描述：绒球金纹满年味；首页浮窗短名「虎头帽」"),
                    ("client/src/config/avatarOptions.ts:108", "金穗学士帽", "描述：步步生花顺意签；首页浮窗短名「学士帽」"),
                    ("client/src/config/avatarOptions.ts:115", "元气小嫩芽", "描述：万物向新萌动芽"),
                    ("client/src/config/avatarOptions.ts:122", "亮漆安全帽", "描述：稳稳护航新一年"),
                    ("client/src/config/avatarOptions.ts:129", "炫彩头戴耳机", "描述：听见跨年好声音"),
                ],
            },
            {
                "title": "战袍（8 款）",
                "items": [
                    ("client/src/config/avatarOptions.ts:139", "星焰流光披风", "描述：双层厚丝绒 · 鎏金波浪摆；首页副文案「朱红鎏金」"),
                    ("client/src/config/avatarOptions.ts:146", "潮酷棒球夹克", "描述：街头撞色条纹 · 刺绣胸章"),
                    ("client/src/config/avatarOptions.ts:152", "云朵毛绒斗篷", "描述：花边云朵下摆 · 软萌绒球；首页副文案「柔暖香芋」"),
                    ("client/src/config/avatarOptions.ts:158", "机能赛博斗篷", "描述：大廓形连帽 · 发光灯带"),
                    ("client/src/config/avatarOptions.ts:165", "冬日国潮羽织", "描述：祥云阔袖斗篷 · 绒领飘带；首页副文案「绯红祥云」"),
                    ("client/src/config/avatarOptions.ts:172", "学院风斗篷风衣", "描述：厚垂坠格纹 · 防风肩披肩"),
                    ("client/src/config/avatarOptions.ts:179", "星夜魔法礼斗", "描述：暗夜丝绒燕尾 · 星芒领结"),
                    ("client/src/config/avatarOptions.ts:186", "星际飞行翼包", "描述：全息能量双翼 · 太空推进"),
                ],
            },
            {
                "title": "手持（5 款）",
                "items": [
                    ("client/src/config/avatarOptions.ts:196", "福字小灯笼", "描述：暖光灯火照前程；首页浮窗短名「小灯笼」"),
                    ("client/src/config/avatarOptions.ts:203", "新年仙女棒", "描述：星花闪烁贺新岁；首页浮窗短名「仙女棒」"),
                    ("client/src/config/avatarOptions.ts:210", "星光笔记本", "描述：自带高光跨年屏"),
                    ("client/src/config/avatarOptions.ts:217", "暖冬热拿铁", "描述：慢享新年好时光；首页浮窗短名「热拿铁」"),
                    ("client/src/config/avatarOptions.ts:224", "定制机械键盘", "描述：立体多彩机械键"),
                ],
            },
            {
                "title": "坐骑 / 动作（8 款，工坊可选 7 款）",
                "items": [
                    ("client/src/config/avatarOptions.ts:234", "滑板酷炫巡游", "描述：脚踏流光滑板 · 压弯滑行；首页副文案「极光双波纹」"),
                    ("client/src/config/avatarOptions.ts:240", "扫帚魔法飞驰", "描述：骑乘飞天扫帚 · 星尘拖尾"),
                    ("client/src/config/avatarOptions.ts:246", "筋斗祥云御风", "描述：脚踩蓬松祥云 · 凌空漫步；首页副文案「新春星火阵」"),
                    ("client/src/config/avatarOptions.ts:252", "跨年蹦迪摇摆", "描述：高举双爪律动 · 派对热舞"),
                    ("client/src/config/avatarOptions.ts:258", "欢快小碎步", "描述：轻盈赴约游园；首页副文案「鎏金祥云环」"),
                    ("client/src/config/avatarOptions.ts:264", "元气蹦蹦跳", "描述：快乐弹性起飞"),
                    ("client/src/config/avatarOptions.ts:270", "自信主角步", "描述：自带高光登场"),
                    ("client/src/config/avatarOptions.ts:276", "乖巧呼吸站", "描述：从容静候新岁；仅保留给猜歌页静态展示，工坊已不再提供"),
                ],
            },
            {
                "title": "光环（5 款）",
                "items": [
                    ("client/src/config/avatarOptions.ts:285", "鎏金祥云环", "描述：瑞金星光环绕"),
                    ("client/src/config/avatarOptions.ts:291", "新春星火阵", "描述：红金火花升腾"),
                    ("client/src/config/avatarOptions.ts:297", "初雪晶簇光", "描述：冬夜冰晶柔光"),
                    ("client/src/config/avatarOptions.ts:303", "极光双波纹", "描述：星夜双环律动"),
                    ("client/src/config/avatarOptions.ts:309", "翠竹灵光阵", "描述：生机绿意脉冲"),
                ],
            },
            {
                "title": "年度气运词与称号模板（跨页面复用）",
                "items": [
                    ("client/src/config/avatarOptions.ts:668", "「{气运词}」{性格词1} · {性格词2} · 2027 攻城狮", "年度称号拼接模板：海报锦带、工坊出金横幅、盲盒称号共用；性格词来自 3 道问答"),
                    ("client/src/utils/quizResolver.ts:27", "鸿运满格、福气加倍、万事顺意、岁岁欢喜、喜乐常伴、星光护体、金光锦鲤、步步生花", "答题路径的气运词池（8 个），决定出金横幅与海报气运签"),
                    ("client/src/utils/nicknameHash.ts:13", "鸿运满格、星光护体、万事顺意、喜乐常伴、福气加倍、岁岁欢喜", "昵称哈希路径的气运词池（6 个），与上一套部分重合但顺序不同"),
                ],
            },
        ],
    },
    {
        "code": "BLESS",
        "title": "新年祝福选词组句库",
        "intro": "工坊「祝福与海报」使用的三段式词库：① 时间 + ② 人物 + ③ 祝福。最终句子由三段直接拼接，再经敏感词与 50 字上限校验；改动时注意拼接后的整句是否通顺、是否超长。",
        "sections": [
            {
                "title": "① 时间（9 句，可作为句子开头）",
                "items": [
                    ("client/src/config/avatarOptions.ts:482", "新的一年，", "通用开场"),
                    ("client/src/config/avatarOptions.ts:483", "叮！2027 已到账，", "网络感开场"),
                    ("client/src/config/avatarOptions.ts:484", "烟花炸响的那一刻，", "画面感开场"),
                    ("client/src/config/avatarOptions.ts:485", "钟声一响，好运开张，", "押韵开场"),
                    ("client/src/config/avatarOptions.ts:486", "跨年倒数 3、2、1，", "倒计时开场"),
                    ("client/src/config/avatarOptions.ts:487", "在攻城狮游园会的今天，", "活动专属开场"),
                    ("client/src/config/avatarOptions.ts:488", "春信寄未名，丁未启华章，", "晚会主题句开场"),
                    ("client/src/config/avatarOptions.ts:489", "趁着晚会的热闹劲儿，", "晚会现场开场"),
                    ("client/src/config/avatarOptions.ts:490", "期末周来临，", "校园梗开场"),
                ],
            },
            {
                "title": "② 人物（6 句）",
                "items": [
                    ("client/src/config/avatarOptions.ts:494", "祝自己", "自我祝福"),
                    ("client/src/config/avatarOptions.ts:495", "祝家人", "家人祝福"),
                    ("client/src/config/avatarOptions.ts:496", "祝同学", "同学祝福"),
                    ("client/src/config/avatarOptions.ts:497", "祝室友", "室友祝福"),
                    ("client/src/config/avatarOptions.ts:498", "祝朋友", "朋友祝福"),
                    ("client/src/config/avatarOptions.ts:499", "祝心里的那个人", "含蓄表白向"),
                ],
            },
            {
                "title": "③ 祝福主题（6 类）",
                "items": [
                    ("client/src/config/avatarOptions.ts:512", "好运", "图标 🍀，含 3 句祝福"),
                    ("client/src/config/avatarOptions.ts:522", "学业", "图标 📚，含 5 句祝福"),
                    ("client/src/config/avatarOptions.ts:534", "健康作息", "图标 💪，含 3 句祝福"),
                    ("client/src/config/avatarOptions.ts:544", "爱情友情", "图标 💕，含 3 句祝福"),
                    ("client/src/config/avatarOptions.ts:554", "吃喝玩乐", "图标 🎮，含 4 句祝福"),
                    ("client/src/config/avatarOptions.ts:565", "未来可期", "图标 🚀，含 3 句祝福"),
                ],
            },
            {
                "title": "③ 祝福句库 · 好运",
                "items": [
                    ("client/src/config/avatarOptions.ts:515", "选课手速拉满，想上的课全都抢到！", "校园选课梗"),
                    ("client/src/config/avatarOptions.ts:516", "锦鲤附体，今晚抽奖必中特等奖！", "晚会抽奖梗"),
                    ("client/src/config/avatarOptions.ts:517", "万事胜意，所求皆如愿，所行皆坦途！", "通用吉祥话"),
                ],
            },
            {
                "title": "③ 祝福句库 · 学业",
                "items": [
                    ("client/src/config/avatarOptions.ts:525", "期末门门高分，挂科永远绕道走！", "期末梗"),
                    ("client/src/config/avatarOptions.ts:526", "复习全押中，考的都会，蒙的全对！", "考试梗"),
                    ("client/src/config/avatarOptions.ts:527", "绩点一路飙升，奖学金稳稳到手！", "绩点/奖学金"),
                    ("client/src/config/avatarOptions.ts:528", "四六级一次过，口语流利到飞起！", "四六级"),
                    ("client/src/config/avatarOptions.ts:529", "代码零 Bug，大作业一次跑通！", "程序员梗"),
                ],
            },
            {
                "title": "③ 祝福句库 · 健康作息",
                "items": [
                    ("client/src/config/avatarOptions.ts:537", "早八不迟到，起床不困难！", "早八梗"),
                    ("client/src/config/avatarOptions.ts:538", "熬夜少一点，头发多一点！", "熬夜掉发梗"),
                    ("client/src/config/avatarOptions.ts:539", "身体倍儿棒，体测长跑轻松跑完！", "体测梗"),
                ],
            },
            {
                "title": "③ 祝福句库 · 爱情友情",
                "items": [
                    ("client/src/config/avatarOptions.ts:547", "脱单成功，甜甜的恋爱从天而降！", "脱单"),
                    ("client/src/config/avatarOptions.ts:548", "和好朋友一起，把大学过成青春电影！", "友情"),
                    ("client/src/config/avatarOptions.ts:549", "宿舍永远和睦，夜聊永远有话题！", "宿舍生活"),
                ],
            },
            {
                "title": "③ 祝福句库 · 吃喝玩乐",
                "items": [
                    ("client/src/config/avatarOptions.ts:557", "吃遍食堂每个窗口都不长肉！", "食堂梗"),
                    ("client/src/config/avatarOptions.ts:558", "快乐像奶茶一样，永远全糖加满！", "奶茶梗"),
                    ("client/src/config/avatarOptions.ts:559", "游戏连胜，抽卡必出金！", "游戏梗"),
                    ("client/src/config/avatarOptions.ts:560", "考完就放飞，寒假想去哪就去哪！", "寒假"),
                ],
            },
            {
                "title": "③ 祝福句库 · 未来可期",
                "items": [
                    ("client/src/config/avatarOptions.ts:568", "保研、考研、出国、实习，全都心想事成！", "升学就业"),
                    ("client/src/config/avatarOptions.ts:569", "灵感爆棚，比赛项目一路拿奖！", "竞赛"),
                    ("client/src/config/avatarOptions.ts:570", "勇敢去闯，在最好的年纪闪闪发光！", "青春向"),
                ],
            },
        ],
    },
    {
        "code": "SONG",
        "title": "新年猜歌",
        "intro": "猜歌玩法：四大玩法 + 21 道音频题 + 称号阶梯 + 晚会曲目许愿池；答对 3 道即可获得最难称号。题库数据在 config/guessSongData.ts，界面文案在 pages/GuessSongPage.tsx，分玩法交互文案在 components/guessSong/，完整题库与线上规则见《线上猜歌题库与规则.md》。",
        "sections": [
            {
                "title": "页头与战绩",
                "items": [
                    ("client/src/pages/GuessSongPage.tsx:411", "信息科学技术学院新年晚会预热 · 春信寄未名 丁未启华章", "页头眉标"),
                    ("client/src/pages/GuessSongPage.tsx:414", "新年猜歌", "页面主标题"),
                    ("client/src/pages/GuessSongPage.tsx:417", "道音频题", "副标题：四大玩法 · {题数} 道音频题 · 答对 3 道解锁最难称号（题数随题库自动变化）"),
                    ("client/src/pages/GuessSongPage.tsx:427", "已答对", "战绩卡顶部说明"),
                    ("client/src/pages/GuessSongPage.tsx:444", "当前称号", "当前称号条标签"),
                    ("client/src/pages/GuessSongPage.tsx:458", "再答对", "距最难称号的提示：再答对 {N} 道即可解锁最难称号"),
                    ("client/src/pages/GuessSongPage.tsx:457", "最难称号已解锁", "已解锁后的提示：最难称号已解锁，继续点亮全题库吧"),
                    ("client/src/pages/GuessSongPage.tsx:501", "四大玩法 · 挑一个开始", "玩法选择区标题"),
                    ("client/src/pages/GuessSongPage.tsx:504", "编号沿用晚会现场环节", "玩法区右侧注释"),
                    ("client/src/pages/GuessSongPage.tsx:544", "已通关", "玩法卡全部答对后的状态标签"),
                    ("client/src/pages/GuessSongPage.tsx:667", "本玩法已答对", "题目卡副标题：第 {x} / {y} 题 · 本玩法已答对 {z} 道"),
                ],
            },
            {
                "title": "称号阶梯（4 档）",
                "items": [
                    ("client/src/config/guessSongData.ts:53", "听歌热身中", "0 道；徽章「热身中」，灰色，仅作为初始称号展示"),
                    ("client/src/config/guessSongData.ts:59", "新春听歌萌狮", "答对 1 道；徽章「1 道达成」，金色"),
                    ("client/src/config/guessSongData.ts:65", "跨年金曲雷达", "答对 2 道；徽章「2 道达成」，珊瑚粉"),
                    ("client/src/config/guessSongData.ts:71", "2027 殿堂中华小曲库", "答对 3 道及以上；徽章「3 道达成」，亮黄，即最难称号"),
                ],
            },
            {
                "title": "四大玩法与规则（页面题目卡上方固定展示）",
                "items": [
                    ("client/src/config/guessSongData.ts:84", "听音识曲", "现场第一环节题型的名称（编号 01）"),
                    ("client/src/config/guessSongData.ts:87", "播放歌曲的前奏或最具辨识度的片段，请根据旋律猜出歌曲名称。同一段可以反复播放，想清楚再作答。", "01 规则；与现场「播放前奏/片段」一致，线上允许反复播放"),
                    ("client/src/config/guessSongData.ts:94", "百变歌声", "现场第一环节 AI 变音题型的名称（编号 02）"),
                    ("client/src/config/guessSongData.ts:97", "歌曲人声经过 AI 变音处理，音色变得陌生，但旋律与节奏基本保留。请透过陌生的声音，找出那首熟悉的歌。", "02 规则；对应现场 AI 变音两题"),
                    ("client/src/config/guessSongData.ts:104", "逆向旋律", "现场第三环节 Part 2 的名称（编号 05）"),
                    ("client/src/config/guessSongData.ts:107", "歌曲片段将以倒放形式呈现，人声与伴奏一起被逆转。当熟悉的旋律被倒转，请凭轮廓猜出它原本的模样。", "05 规则；对应现场 15 秒倒放"),
                    ("client/src/config/guessSongData.ts:114", "循迹寻歌", "现场第三环节 Part 3 的名称（编号 06）"),
                    ("client/src/config/guessSongData.ts:117", "先播放 15 秒伴奏，关键词会逐条给出（主题、背景、歌手或歌词意象）。实在想不起来，可以听原曲片段进入第二阶段；两个阶段答对都算过关。", "06 规则；对应现场「伴奏 + 递进关键词 + 原曲」两阶段"),
                ],
            },
            {
                "title": "题目区与答题反馈",
                "items": [
                    ("client/src/components/guessSong/QuestionStage.tsx:23", "可以反复播放，不限制次数；想清楚再提交答案。", "01/02/05 单段音频题的提示"),
                    ("client/src/components/guessSong/QuestionStage.tsx:56", "第一阶段 · 15 秒伴奏", "06 第一阶段伴奏标签"),
                    ("client/src/components/guessSong/QuestionStage.tsx:87", "待解锁 · 继续争取线索", "06 尚未解锁的关键词占位"),
                    ("client/src/components/guessSong/QuestionStage.tsx:100", "再给一个关键词", "06 解锁下一条关键词的按钮"),
                    ("client/src/components/guessSong/QuestionStage.tsx:119", "进入第二阶段：听原曲片段", "06 第二阶段入口按钮标题"),
                    ("client/src/components/guessSong/QuestionStage.tsx:122", "猜不出来也没关系，原曲片段会更容易辨认；答对同样计入战绩。", "06 第二阶段入口按钮说明"),
                    ("client/src/pages/GuessSongPage.tsx:738", "写下你猜到的歌名（中英文均可）", "答题输入框占位"),
                    ("client/src/pages/GuessSongPage.tsx:748", "提交答案", "提交按钮"),
                    ("client/src/pages/GuessSongPage.tsx:756", "换一题", "跳过当前题按钮"),
                    ("client/src/pages/GuessSongPage.tsx:324", "请先写下你猜到的歌名", "空输入时的提示条"),
                    ("client/src/pages/GuessSongPage.tsx:331", "这次没猜中，再听一遍试试", "答错反馈"),
                    ("client/src/pages/GuessSongPage.tsx:332", "小提示：", "答错反馈的第二行：玩法提示前缀"),
                    ("client/src/pages/GuessSongPage.tsx:349", "答对《", "答对反馈（动态歌名；分「解锁称号」「全题库点亮」「普通答对」三种后缀）"),
                    ("client/src/pages/GuessSongPage.tsx:704", "答案", "答对后的答案卡标题"),
                    ("client/src/pages/GuessSongPage.tsx:725", "下一题", "答对后切换下一题"),
                    ("client/src/pages/GuessSongPage.tsx:629", "猜歌进行中 · 小狮子也在竖着耳朵听", "3D 舞台底部提示（未答对状态）"),
                    ("client/src/pages/GuessSongPage.tsx:628", "答对啦！小狮子为你转起了光环", "3D 舞台底部提示（答对后庆祝）"),
                    ("client/src/pages/GuessSongPage.tsx:846", "猜歌音频取自", "页脚音频来源说明：仅用于本次院内预热活动"),
                ],
            },
            {
                "title": "题库（21 题，答案只在答对后展示）",
                "items": [
                    ("client/src/config/guessSongData.ts:238", "说爱你", "hear-01 · 蔡依林；01 听音识曲 · 前奏 19.5s"),
                    ("client/src/config/guessSongData.ts:248", "下雨天", "hear-02 · 南拳妈妈；01 听音识曲 · 前奏 19.5s"),
                    ("client/src/config/guessSongData.ts:258", "浪费", "hear-03 · 林宥嘉；01 听音识曲 · 前奏 15s"),
                    ("client/src/config/guessSongData.ts:268", "Havana", "hear-04 · Camila Cabello；01 听音识曲 · 前奏 19.5s"),
                    ("client/src/config/guessSongData.ts:278", "指纹", "hear-05 · 杜宣达；01 听音识曲 · 前奏 19.5s"),
                    ("client/src/config/guessSongData.ts:288", "野子", "hear-06 · 苏运莹；01 听音识曲 · 副歌 24s"),
                    ("client/src/config/guessSongData.ts:300", "想你时风起", "voice-01 · 单依纯；02 百变歌声 · AI 变音 24s"),
                    ("client/src/config/guessSongData.ts:310", "旅行中忘记", "voice-02 · 袁娅维；02 百变歌声 · AI 变音 24s"),
                    ("client/src/config/guessSongData.ts:320", "我用什么把你留住", "voice-03 · 福禄寿 FloruitShow；02 百变歌声 · AI 变音 24s"),
                    ("client/src/config/guessSongData.ts:330", "Beauty And A Beat", "voice-04 · Justin Bieber / Nicki Minaj；02 百变歌声 · AI 变音 24s"),
                    ("client/src/config/guessSongData.ts:340", "If I Ain't Got You", "voice-05 · Alicia Keys；02 百变歌声 · AI 变音 28s"),
                    ("client/src/config/guessSongData.ts:434", "童话", "reverse-01 · 光良；05 逆向旋律 · 倒放 15s"),
                    ("client/src/config/guessSongData.ts:444", "突然好想你", "reverse-02 · 五月天；05 逆向旋律 · 倒放 15s"),
                    ("client/src/config/guessSongData.ts:454", "天外来物", "reverse-03 · 薛之谦；05 逆向旋律 · 倒放 15s"),
                    ("client/src/config/guessSongData.ts:464", "雪落下的声音", "reverse-04 · 陆虎；05 逆向旋律 · 倒放 15s"),
                    ("client/src/config/guessSongData.ts:474", "Poker Face", "reverse-05 · Lady Gaga；05 逆向旋律 · 倒放 15s"),
                    ("client/src/config/guessSongData.ts:484", "你是我的风景", "reverse-06 · 何洁；05 逆向旋律 · 倒放 15s"),
                    ("client/src/config/guessSongData.ts:496", "爱笑的眼睛", "clue-01 · 徐若瑄；06 循迹寻歌 · 伴奏 + 原曲；关键词：失恋的释然 / 镜子 / 林俊杰作曲"),
                    ("client/src/config/guessSongData.ts:511", "想你的365天", "clue-02 · 李玟；06 循迹寻歌 · 伴奏 + 原曲；关键词：久别的思念 / 四季明信片 / 宝莲灯"),
                    ("client/src/config/guessSongData.ts:526", "Hello", "clue-03 · Adele；06 循迹寻歌 · 伴奏 + 原曲；关键词：多年后的歉意 / 电话 / 专辑《25》"),
                    ("client/src/config/guessSongData.ts:541", "巴拉莱卡（The Rod）", "clue-04 · 门尼；06 循迹寻歌 · 伴奏 + 原曲；关键词：童年阴影 / 风雪壁炉 / 俄罗斯三角琴"),
                ],
            },
            {
                "title": "晚会曲目许愿池",
                "items": [
                    ("client/src/pages/GuessSongPage.tsx:768", "晚会曲目许愿池", "许愿池卡片标题"),
                    ("client/src/pages/GuessSongPage.tsx:776", "想在现场听到哪首歌？许愿结果会进入晚会曲目池", "许愿池副标题"),
                    ("client/src/pages/GuessSongPage.tsx:788", "许愿曲目名称（必填）", "曲名输入框占位（上限 40 字）"),
                    ("client/src/pages/GuessSongPage.tsx:797", "歌手 / 原唱（选填）", "歌手输入框占位（上限 30 字）"),
                    ("client/src/pages/GuessSongPage.tsx:809", "想听的原因或舞台许愿（选填）", "寄语输入框占位（上限 80 字）"),
                    ("client/src/pages/GuessSongPage.tsx:818", "投入许愿池", "提交按钮"),
                    ("client/src/pages/GuessSongPage.tsx:818", "提交中...", "提交中按钮文案"),
                    ("client/src/pages/GuessSongPage.tsx:372", "请填写希望登台的曲目名称", "曲名为空提示"),
                    ("client/src/pages/GuessSongPage.tsx:398", "许愿成功！《", "提交成功反馈：许愿成功！《{歌名}》已提交"),
                ],
            },
            {
                "title": "读屏辅助标签（aria-label）",
                "items": [
                    ("client/src/components/guessSong/AudioClipPlayer.tsx:106", "播放音频", "播放按钮 aria-label"),
                    ("client/src/components/guessSong/AudioClipPlayer.tsx:106", "暂停音频", "暂停按钮 aria-label"),
                    ("client/src/components/guessSong/AudioClipPlayer.tsx:164", "音频播放进度条", "进度条 aria-label"),
                    ("client/src/pages/GuessSongPage.tsx:735", "输入歌名", "答题框 aria-label"),
                    ("client/src/pages/GuessSongPage.tsx:372", "曲目名称", "许愿曲名 aria-label"),
                    ("client/src/pages/GuessSongPage.tsx:794", "歌手或原唱", "许愿歌手 aria-label"),
                    ("client/src/pages/GuessSongPage.tsx:806", "许愿寄语", "许愿寄语 aria-label"),
                ],
            },
        ],
    },
    {
        "code": "PLAZA",
        "title": "游园广场",
        "intro": "3D 燕园夜景广场：小狮子随机漫步，头顶仅展示祝福语（当前实现不展示昵称与照片）。本页文案以 HUD 按钮和提示为主。",
        "sections": [
            {
                "title": "顶部状态与操作",
                "items": [
                    ("client/src/pages/PlazaPage.tsx:599", "2027 燕园新年游园广场", "左上角场景标题"),
                    ("client/src/pages/PlazaPage.tsx:602", "{N} 只游园中", "同屏数量胶囊（上限 18 只）"),
                    ("client/src/pages/PlazaPage.tsx:456", "跟随我的狮", "进入跟随视角按钮"),
                    ("client/src/pages/PlazaPage.tsx:456", "退出跟随", "跟随中再次点击的按钮文案"),
                    ("client/src/pages/PlazaPage.tsx:469", "隐藏祝福", "祝福气泡显示中，按钮提示可隐藏"),
                    ("client/src/pages/PlazaPage.tsx:469", "显示祝福", "祝福气泡已隐藏，按钮提示可显示"),
                    ("client/src/pages/PlazaPage.tsx:481", "换一批", "重新抽取同屏小狮子"),
                    ("client/src/pages/PlazaPage.tsx:489", "去定制我的", "尚未创建形象时的入口"),
                    ("client/src/pages/PlazaPage.tsx:489", "修改我的狮", "已有形象时的入口"),
                ],
            },
            {
                "title": "跟随提示与空状态",
                "items": [
                    ("client/src/pages/PlazaPage.tsx:434", "还没有你的攻城狮，快去「定制工坊」创建一只吧！", "未创建形象时点「跟随我的狮」的浮层提示，2.6 秒消失"),
                    ("client/src/pages/PlazaPage.tsx:622", "正在跟随你的攻城狮 · 拖动可自由旋转视角", "跟随模式底部提示"),
                    ("client/src/components/three/LionAvatar3D.tsx:50", "（用户祝福语）", "每只狮子头顶气泡仅渲染祝福文本；数据层不含昵称/照片字段"),
                ],
            },
        ],
    },
    {
        "code": "ADMIN",
        "title": "管理审核后台",
        "intro": "内部审核端：密码登录 → 攻城狮审核 / 曲目许愿池审核 → 通过、驳回、重置、备注、导出 JSON。全部文案集中在 pages/AdminPage.tsx，接口错误提示来自 services/adminApi.ts。",
        "sections": [
            {
                "title": "登录页",
                "items": [
                    ("client/src/pages/AdminPage.tsx:350", "正在校验后台会话...", "进入 /admin 时的会话校验占位"),
                    ("client/src/pages/AdminPage.tsx:364", "管理审核后台", "登录页主标题"),
                    ("client/src/pages/AdminPage.tsx:367", "信息科学技术学院 · 2027 攻城狮游园会 · 内部审核后台", "登录页副标题"),
                    ("client/src/pages/AdminPage.tsx:376", "访问密码", "密码输入框标签"),
                    ("client/src/pages/AdminPage.tsx:389", "请输入后台访问密码", "密码输入框占位"),
                    ("client/src/pages/AdminPage.tsx:402", "隐藏密码 / 显示密码", "密码可见性按钮 aria-label"),
                    ("client/src/pages/AdminPage.tsx:419", "解锁进入审核后台", "登录按钮"),
                    ("client/src/pages/AdminPage.tsx:419", "验证中...", "登录请求中按钮"),
                    ("client/src/pages/AdminPage.tsx:209", "请输入访问密码", "未填写密码的前端提示"),
                    ("client/src/pages/AdminPage.tsx:217", "验证失败", "登录接口无错误信息时的兜底"),
                    ("client/src/pages/AdminPage.tsx:429", "返回活动首页", "登录页返回链接"),
                ],
            },
            {
                "title": "后台头部与工具栏",
                "items": [
                    ("client/src/pages/AdminPage.tsx:447", "2027 攻城狮游园会 · 后台审核中心", "后台主标题"),
                    ("client/src/pages/AdminPage.tsx:450", "信息科学技术学院新年晚会预热 · 审核用户昵称、上传照片与形象搭配", "后台副标题（描述审核职责）"),
                    ("client/src/pages/AdminPage.tsx:463", "刷新数据", "重新拉取列表"),
                    ("client/src/pages/AdminPage.tsx:472", "导出审核记录 JSON", "按当前页签导出 JSON"),
                    ("client/src/pages/AdminPage.tsx:480", "返回前台", "跳回活动首页"),
                    ("client/src/pages/AdminPage.tsx:489", "退出登录", "清除后台会话"),
                    ("client/src/pages/AdminPage.tsx:510", "攻城狮审核", "页签 1"),
                    ("client/src/pages/AdminPage.tsx:538", "待审 {N}", "页签 1 的待审数量角标"),
                    ("client/src/pages/AdminPage.tsx:536", "曲目许愿池审核", "页签 2"),
                    ("client/src/pages/AdminPage.tsx:564", "待审 {N}", "页签 2 的待审数量角标"),
                ],
            },
            {
                "title": "统计概览",
                "items": [
                    ("client/src/pages/AdminPage.tsx:553", "全部提交", "攻城狮统计 1"),
                    ("client/src/pages/AdminPage.tsx:554", "待审核", "攻城狮统计 2"),
                    ("client/src/pages/AdminPage.tsx:555", "审核通过", "攻城狮统计 3"),
                    ("client/src/pages/AdminPage.tsx:556", "审核不通过", "攻城狮统计 4"),
                    ("client/src/pages/AdminPage.tsx:557", "含上传照片", "攻城狮统计 5"),
                    ("client/src/pages/AdminPage.tsx:573", "全部许愿", "许愿池统计 1"),
                    ("client/src/pages/AdminPage.tsx:574", "待审核", "许愿池统计 2"),
                    ("client/src/pages/AdminPage.tsx:575", "审核通过", "许愿池统计 3"),
                    ("client/src/pages/AdminPage.tsx:576", "审核不通过", "许愿池统计 4"),
                ],
            },
            {
                "title": "筛选、搜索与状态徽章",
                "items": [
                    ("client/src/pages/AdminPage.tsx:597", "全部 ({N})", "攻城狮筛选：全部"),
                    ("client/src/pages/AdminPage.tsx:598", "待审核 ({N})", "攻城狮筛选：待审核"),
                    ("client/src/pages/AdminPage.tsx:599", "已通过 ({N})", "攻城狮筛选：已通过"),
                    ("client/src/pages/AdminPage.tsx:600", "不通过 ({N})", "攻城狮筛选：不通过"),
                    ("client/src/pages/AdminPage.tsx:603", "全部 ({N})", "许愿池筛选：全部"),
                    ("client/src/pages/AdminPage.tsx:604", "待审核 ({N})", "许愿池筛选：待审核"),
                    ("client/src/pages/AdminPage.tsx:605", "已通过 ({N})", "许愿池筛选：已通过"),
                    ("client/src/pages/AdminPage.tsx:606", "不通过 ({N})", "许愿池筛选：不通过"),
                    ("client/src/pages/AdminPage.tsx:634", "仅看含照片", "攻城狮筛选开关"),
                    ("client/src/pages/AdminPage.tsx:647", "搜索昵称、祝福语或记录 ID…", "攻城狮搜索框占位"),
                    ("client/src/pages/AdminPage.tsx:648", "搜索曲目名称、歌手、寄语或 ID…", "许愿池搜索框占位"),
                    ("client/src/pages/AdminPage.tsx:677", "✓ {提示内容}", "操作成功提示前缀，2.6 秒消失"),
                    ("client/src/pages/AdminPage.tsx:99", "已通过", "状态徽章：通过（绿色）"),
                    ("client/src/pages/AdminPage.tsx:107", "不通过", "状态徽章：驳回（红色）"),
                    ("client/src/pages/AdminPage.tsx:114", "待审核", "状态徽章：待审（金色）"),
                ],
            },
            {
                "title": "攻城狮审核卡片",
                "items": [
                    ("client/src/pages/AdminPage.tsx:672", "正在读取攻城狮档案...", "首次加载占位"),
                    ("client/src/pages/AdminPage.tsx:677", "暂无用户提交的攻城狮记录，用户在工坊提交后将自动保存并展示在这里。", "空列表提示"),
                    ("client/src/pages/AdminPage.tsx:678", "当前筛选条件下没有匹配的记录。", "筛选无结果提示"),
                    ("client/src/pages/AdminPage.tsx:733", "3D 预览", "打开单实例 3D 预览弹窗"),
                    ("client/src/pages/AdminPage.tsx:744", "提交：{时间}", "提交时间前缀"),
                    ("client/src/pages/AdminPage.tsx:746", "审核：{时间}", "审核时间前缀（审核后显示）"),
                    ("client/src/pages/AdminPage.tsx:742", "上传图片", "照片区域标题"),
                    ("client/src/pages/AdminPage.tsx:760", "查看大图", "照片悬浮角标"),
                    ("client/src/pages/AdminPage.tsx:766", "未上传图片", "无照片占位"),
                    ("client/src/pages/AdminPage.tsx:775", "攻城狮形象搭配", "搭配区域标题"),
                    ("client/src/pages/AdminPage.tsx:691", "表情", "搭配槽位名 1"),
                    ("client/src/pages/AdminPage.tsx:692", "头饰", "搭配槽位名 2"),
                    ("client/src/pages/AdminPage.tsx:693", "战袍", "搭配槽位名 3"),
                    ("client/src/pages/AdminPage.tsx:694", "坐骑", "搭配槽位名 4"),
                    ("client/src/pages/AdminPage.tsx:695", "手持", "搭配槽位名 5"),
                    ("client/src/pages/AdminPage.tsx:696", "光环", "搭配槽位名 6"),
                    ("client/src/pages/AdminPage.tsx:804", "新年祝福", "祝福语区域标题"),
                    ("client/src/pages/AdminPage.tsx:825", "审核备注（选填，例如：照片清晰可上大屏 / 照片含敏感信息）", "审核备注输入框占位（上限 120 字）"),
                    ("client/src/pages/AdminPage.tsx:841", "审核通过", "通过按钮"),
                    ("client/src/pages/AdminPage.tsx:855", "审核不通过", "驳回按钮"),
                    ("client/src/pages/AdminPage.tsx:866", "重置待审", "恢复为待审核按钮（非待审状态显示）"),
                    ("client/src/pages/AdminPage.tsx:276", "已通过并保存至审核文件", "审核通过后的提示后缀"),
                    ("client/src/pages/AdminPage.tsx:278", "已标记不通过并保存至审核文件", "驳回后的提示后缀"),
                    ("client/src/pages/AdminPage.tsx:279", "已重置为待审核", "重置后的提示后缀"),
                    ("client/src/pages/AdminPage.tsx:80", "—", "时间缺失时的占位符"),
                    ("client/src/pages/AdminPage.tsx:755", "{昵称} 上传照片", "照片缩略图 alt（读屏可见）"),
                    ("client/src/pages/AdminPage.tsx:1029", "{昵称} 大图", "大图预览 alt（读屏可见）"),
                ],
            },
            {
                "title": "曲目许愿池审核卡片",
                "items": [
                    ("client/src/pages/AdminPage.tsx:881", "正在读取曲目许愿池...", "首次加载占位"),
                    ("client/src/pages/AdminPage.tsx:886", "暂无曲目许愿记录，用户在新年猜歌页提交后将展示在这里。", "空列表提示"),
                    ("client/src/pages/AdminPage.tsx:887", "当前筛选条件下没有匹配的许愿记录。", "筛选无结果提示"),
                    ("client/src/pages/AdminPage.tsx:923", "歌手 / 原唱", "许愿字段 1"),
                    ("client/src/pages/AdminPage.tsx:931", "许愿寄语", "许愿字段 2"),
                    ("client/src/pages/AdminPage.tsx:926", "未填写", "歌手为空占位"),
                    ("client/src/pages/AdminPage.tsx:934", "未填写", "寄语为空占位"),
                    ("client/src/pages/AdminPage.tsx:951", "审核备注（选填，例如：已排入正式歌单 / 曲目不合适）", "许愿审核备注占位（上限 120 字）"),
                    ("client/src/pages/AdminPage.tsx:967", "审核通过", "许愿通过按钮"),
                    ("client/src/pages/AdminPage.tsx:981", "审核不通过", "许愿驳回按钮"),
                    ("client/src/pages/AdminPage.tsx:992", "重置待审", "许愿重置按钮"),
                    ("client/src/pages/AdminPage.tsx:247", "已通过", "许愿审核提示后缀"),
                    ("client/src/pages/AdminPage.tsx:249", "已标记不通过", "许愿驳回提示后缀"),
                    ("client/src/pages/AdminPage.tsx:250", "已重置为待审核", "许愿重置提示后缀"),
                ],
            },
            {
                "title": "预览弹窗与错误提示",
                "items": [
                    ("client/src/pages/AdminPage.tsx:1063", "{昵称} · 上传原图 ({比例})", "照片大图弹窗标题"),
                    ("client/src/pages/AdminPage.tsx:1095", "{昵称} 的 3D 攻城狮预览", "3D 预览弹窗标题"),
                    ("client/src/pages/AdminPage.tsx:1052", "拖拽可 360° 查看全部配饰与光环细节", "3D 预览弹窗说明"),
                    ("client/src/pages/AdminPage.tsx:178", "加载数据失败", "列表加载异常兜底"),
                    ("client/src/pages/AdminPage.tsx:285", "审核保存失败", "审核接口异常兜底"),
                    ("client/src/pages/AdminPage.tsx:256", "曲目审核保存失败", "许愿审核接口异常兜底"),
                    ("client/src/pages/AdminPage.tsx:311", "导出失败", "导出异常兜底"),
                ],
            },
        ],
    },
    {
        "code": "POSTER",
        "title": "新年海报",
        "intro": "点击「生成海报」后在浏览器 Canvas 本地合成的 1080×1680 贺岁海报，文字全部绘制在图片里，不来自页面 DOM。文案在 utils/posterGenerator.ts。",
        "sections": [
            {
                "title": "报头与主标题区",
                "items": [
                    ("client/src/utils/posterGenerator.ts:849", "信息科学技术学院 · 2027 新年晚会预热", "顶部眉标（字距加宽）"),
                    ("client/src/utils/posterGenerator.ts:878", "2027", "标题区背景巨型水印"),
                    ("client/src/utils/posterGenerator.ts:883", "2027", "主标题年份部分"),
                    ("client/src/utils/posterGenerator.ts:884", "攻城狮游园会", "主标题中文部分"),
                    ("client/src/utils/posterGenerator.ts:983", "✦  {年度称号}  ✦", "年度称号锦带；年度称号由「气运词 + 两个性格词 + 2027 攻城狮」组成"),
                    ("client/src/utils/posterGenerator.ts:842", "福", "左上宫灯灯面字"),
                    ("client/src/utils/posterGenerator.ts:843", "春", "右上宫灯灯面字"),
                ],
            },
            {
                "title": "形象展台区",
                "items": [
                    ("client/src/utils/posterGenerator.ts:1199", "✦ NO. 2027-{编号}", "左上角典藏编号铭牌，编号为 01–99 的幸运数字"),
                    ("client/src/utils/posterGenerator.ts:1150", "新年气运 · {气运词}", "右上角朱红气运签（如「新年气运 · 鸿运满格」）"),
                    ("client/src/utils/posterGenerator.ts:689", "2027 攻城狮游园会", "3D 截图缺失时降级徽章下方文字"),
                    ("client/src/utils/posterGenerator.ts:685", "狮", "3D 截图缺失时降级徽章主字"),
                ],
            },
            {
                "title": "贺笺区",
                "items": [
                    ("client/src/utils/posterGenerator.ts:1262", "贺", "左上圆形朱红印章字"),
                    ("client/src/utils/posterGenerator.ts:1264", "2027 新春祈福签", "右上角红色胶囊"),
                    ("client/src/utils/posterGenerator.ts:1281", "攻城狮新年贺笺", "贺笺标题"),
                    ("client/src/utils/posterGenerator.ts:710", "愿 2027 岁岁欢喜，万事胜意！", "祝福语兜底（用户未填写时）"),
                    ("client/src/utils/posterGenerator.ts:1436", "{头饰} / {战袍} / {手持} / {光环}", "贺笺底部 4 个装备标签，取自「形象选项文案库」"),
                    ("client/src/utils/posterGenerator.ts:1423", "✦ 头像已收录 · 有机会与你的小狮子同登晚会现场 ✦", "上传过照片时的贺笺脚注（海报本身不绘制照片）"),
                    ("client/src/utils/posterGenerator.ts:1424", "✦ 春信寄未名 · 丁未启华章 · 攻城狮游园会典藏 ✦", "未上传照片时的贺笺脚注"),
                    ("client/src/utils/posterGenerator.ts:1502", "新年大吉", "右下朱文方印（2×2 篆刻排版）"),
                    ("client/src/utils/posterGenerator.ts:1224", "福", "贺笺右下淡红福字底纹"),
                ],
            },
            {
                "title": "票根与二维码邀约区",
                "items": [
                    ("client/src/utils/posterGenerator.ts:659", "福", "二维码中心徽章字"),
                    ("client/src/utils/posterGenerator.ts:1499", "扫码加入 2027 攻城狮游园会", "二维码右侧主文案（⚠️ 当前二维码为装饰性矩阵，不可真实扫描）"),
                    ("client/src/utils/posterGenerator.ts:1503", "春信寄未名  丁未启华章 · 晚会现场大屏见！", "二维码右侧副文案（两个空格分隔）"),
                    ("client/src/utils/posterGenerator.ts:1507", "信息科学技术学院 2027 新年晚会系列预热活动", "二维码右侧落款"),
                    ("client/src/utils/posterGenerator.ts:1595", "丁未华章", "最右侧竖排题跋（逐字竖排）"),
                    ("client/src/utils/posterGenerator.ts:1606", "2027攻城狮游园会海报_NO{编号}.png", "下载文件名"),
                ],
            },
            {
                "title": "兜底文案",
                "items": [
                    ("client/src/utils/posterGenerator.ts:711", "2027 新年攻城狮", "年度称号兜底"),
                    ("client/src/utils/posterGenerator.ts:712", "鸿运满格", "气运词兜底"),
                ],
            },
        ],
    },
    {
        "code": "SCENE",
        "title": "3D 场景与道具内嵌文字",
        "intro": "绘制在 3D 贴图/纹理上的文字，不是 HTML 文案。修改后需要重新生成纹理（刷新页面即可），部分文字会在广场远景或角色近景中出现。",
        "sections": [
            {
                "title": "游园广场场景",
                "items": [
                    ("client/src/components/three/PkuPlazaStage.tsx:201", "北京大学", "北大西门黑金牌匾（广场西北侧地标）"),
                ],
            },
            {
                "title": "角色与道具贴图",
                "items": [
                    ("client/src/utils/proceduralTextures.ts:325", "福", "手持「福字小灯笼」灯面"),
                    ("client/src/utils/proceduralTextures.ts:343", "2027 ✨", "手持「星光笔记本」屏幕主文字"),
                    ("client/src/utils/proceduralTextures.ts:347", "HAPPY NEW YEAR", "笔记本屏幕副文字"),
                    ("client/src/utils/proceduralTextures.ts:434", "2027", "手持「暖冬热拿铁」杯套圆标"),
                    ("client/src/utils/proceduralTextures.ts:544", "27", "战袍「潮酷棒球夹克」胸前数字"),
                    ("client/src/utils/proceduralTextures.ts:568", "27", "棒球夹克金边刺绣胸章"),
                    ("client/src/utils/proceduralTextures.ts:619", "EECS LION", "棒球夹克背部大背章英文"),
                    ("client/src/utils/proceduralTextures.ts:623", "2027", "棒球夹克背部大背章年份"),
                    ("client/src/utils/proceduralTextures.ts:818", "CYBER//2027", "战袍「机能赛博斗篷」面料微缩标识"),
                    ("client/src/utils/proceduralTextures.ts:921", "27", "战袍「学院风斗篷风衣」盾形校徽"),
                    ("client/src/utils/proceduralTextures.ts:967", "福", "战袍「冬日国潮羽织」背部金框福字圆章"),
                ],
            },
        ],
    },
    {
        "code": "SYS",
        "title": "校验、错误与系统提示",
        "intro": "用户在实际操作中可能看到的校验与错误文案，前后端各有一套（后端为准）。修改时建议前后端同步，避免同一错误出现两种说法。",
        "sections": [
            {
                "title": "输入校验（前端 + 后端共用模板）",
                "items": [
                    ("client/src/utils/sensitiveFilter.ts:85", "请先填写{字段名}", "空值提示；字段名可为「昵称」「新年祝福」"),
                    ("client/src/utils/sensitiveFilter.ts:90", "{字段名}不能超过 {N} 个字符", "超长提示；昵称 16 字、祝福 50 字"),
                    ("client/src/utils/sensitiveFilter.ts:98", "{字段名}包含不适宜展示的词汇（{命中词}），请换一句暖心表达吧", "敏感词提示；会把命中的词回显给用户"),
                    ("client/src/services/plazaStore.ts:381", "提交失败，请稍后重试", "提交形象接口失败兜底"),
                    ("client/src/services/plazaStore.ts:422", "无法连接服务器保存你的攻城狮，请确认后端服务已启动", "网络异常（开发环境常见）"),
                    ("client/src/services/songWishApi.ts:30", "提交失败，请稍后重试", "许愿接口失败兜底"),
                    ("client/src/services/songWishApi.ts:34", "无法连接服务器，请确认后端服务已运行", "许愿网络异常"),
                    ("client/src/services/adminApi.ts:33", "登录失败", "登录接口失败兜底"),
                    ("client/src/services/adminApi.ts:37", "无法连接后台服务，请确认后端服务已运行", "后台登录网络异常"),
                    ("client/src/services/adminApi.ts:70", "加载投稿列表失败", "后台列表加载失败"),
                    ("client/src/services/adminApi.ts:99", "保存审核结果失败", "审核保存失败"),
                    ("client/src/services/adminApi.ts:113", "获取审核汇总文件失败", "导出审核记录失败"),
                    ("client/src/services/adminApi.ts:136", "加载曲目许愿列表失败", "许愿列表加载失败"),
                    ("client/src/services/adminApi.ts:165", "保存曲目审核结果失败", "许愿审核保存失败"),
                ],
            },
            {
                "title": "接口错误（服务端返回给前端）",
                "items": [
                    ("server/src/index.mjs:89", "请求体过大", "上传/请求超过大小限制"),
                    ("server/src/index.mjs:118", "JSON 格式无效", "请求体不是合法 JSON"),
                    ("server/src/index.mjs:142", "表单数据解析失败", "multipart 表单解析失败"),
                    ("server/src/index.mjs:151", "形象配置 JSON 格式错误", "config_json 无法解析"),
                    ("server/src/index.mjs:188", "仅支持 JPG / PNG 图片格式", "Base64 上传格式不符"),
                    ("server/src/index.mjs:428", "尝试次数过多，请 {N} 秒后再试", "后台登录限流（429）"),
                    ("server/src/index.mjs:437", "访问密码不正确", "后台密码错误（401）"),
                    ("server/src/index.mjs:458", "未登录或登录已过期", "后台会话失效（401）"),
                    ("server/src/index.mjs:500", "图片文件不存在", "审核照片丢失（404）"),
                    ("server/src/index.mjs:511", "接口不存在", "未知后台接口（404）"),
                    ("server/src/index.mjs:547", "服务器内部错误", "500 时对外的统一提示"),
                ],
            },
            {
                "title": "形象配置校验（服务端）",
                "items": [
                    ("server/src/validation.mjs:145", "攻城狮形象配置格式不正确", "配置缺失或不是对象"),
                    ("server/src/validation.mjs:154", "无效的头饰配置", "headwear 不在允许枚举内"),
                    ("server/src/validation.mjs:155", "无效的战袍配置", "outfit 不在允许枚举内"),
                    ("server/src/validation.mjs:156", "无效的手持配置", "handheld 不在允许枚举内"),
                    ("server/src/validation.mjs:157", "无效的坐骑/动作配置", "animation 不在允许枚举内"),
                    ("server/src/validation.mjs:158", "无效的表情配置", "expression 不在允许枚举内"),
                    ("server/src/validation.mjs:159", "无效的光环配置", "aura_effect 不在允许枚举内"),
                ],
            },
            {
                "title": "照片校验（服务端）",
                "items": [
                    ("server/src/validation.mjs:179", "上传图片为空", "空文件"),
                    ("server/src/validation.mjs:182", "图片大小不能超过 5MB", "超过 5MB"),
                    ("server/src/validation.mjs:203", "图片类型与文件内容不匹配", "扩展名/MIME 与文件头不一致"),
                    ("server/src/validation.mjs:214", "仅支持 JPG / PNG 格式的图片", "不支持的图片类型"),
                ],
            },
            {
                "title": "记录操作错误（内部，通常被统一为「服务器内部错误」）",
                "items": [
                    ("server/src/storage.mjs:369", "无效的记录 ID", "审核时 ID 格式非法"),
                    ("server/src/storage.mjs:374", "无效的审核状态", "审核状态不在 pending/approved/rejected 内"),
                    ("server/src/storage.mjs:382", "未找到对应的攻城狮提交记录", "记录已被删除"),
                    ("server/src/storage.mjs:532", "无效的许愿记录 ID", "许愿审核 ID 非法"),
                    ("server/src/storage.mjs:537", "无效的审核状态", "许愿审核状态非法"),
                    ("server/src/storage.mjs:546", "未找到对应的曲目许愿记录", "许愿记录已被删除"),
                ],
            },
        ],
    },
    {
        "code": "DATA",
        "title": "广场演示数据（种子祝福语）",
        "intro": "当线上真实投稿不足 12 条时，广场会自动补充这 14 条内置祝福，保证演示时不空场。它们同样出现在广场气泡中，属于对外可见文案，上线前建议替换或确认。",
        "sections": [
            {
                "title": "14 条种子祝福（client/src/services/plazaStore.ts）",
                "items": [
                    ("client/src/services/plazaStore.ts:16", "新的一年，祝亲爱的家人万事胜意，所求皆如愿，所行皆坦途！", "种子 1；搭配：二进雉 + 星焰披风 + 小灯笼 + 小碎步"),
                    ("client/src/services/plazaStore.ts:30", "告别早八的 2026，祝卷了一整年的自己熬夜少一点，头发多一点！", "种子 2；搭配：耳机 + 棒球夹克 + 拿铁 + 滑板"),
                    ("client/src/services/plazaStore.ts:44", "叮！2027 已到账，祝晚会现场的所有朋友锦鲤附体，今晚抽奖必中特等奖！", "种子 3；搭配：学士帽 + 礼斗 + 仙女棒 + 扫帚"),
                    ("client/src/services/plazaStore.ts:58", "趁着晚会的热闹劲儿，祝屏幕前闪闪发光的你快乐像奶茶一样，永远全糖加满！", "种子 4；搭配：嫩芽 + 云朵斗篷 + 拿铁 + 祥云"),
                    ("client/src/services/plazaStore.ts:72", "跨年倒数 3、2、1，祝社团里一起折腾的伙伴们和好朋友一起，把大学过成青春电影！", "种子 5；搭配：虎头帽 + 羽织 + 仙女棒 + 蹦迪"),
                    ("client/src/services/plazaStore.ts:86", "期末冲刺开始前，祝一起刷夜赶 DDL 的战友们代码零 Bug，大作业一次跑通！", "种子 6；搭配：安全帽 + 飞行翼包 + 键盘 + 主角步"),
                    ("client/src/services/plazaStore.ts:100", "烟花炸响的那一刻，祝心里偷偷惦记的那个人勇敢去闯，在最好的年纪闪闪发光！", "种子 7；搭配：二进雉 + 羽织 + 小灯笼 + 小碎步"),
                    ("client/src/services/plazaStore.ts:114", "考前最后一次狂欢，祝同一个宿舍的好室友们考完就放飞，寒假想去哪就去哪！", "种子 8；搭配：耳机 + 赛博斗篷 + 笔记本 + 滑板"),
                    ("client/src/services/plazaStore.ts:128", "大学时光的每一天里，祝同班的每一位同学和好朋友一起，把大学过成青春电影！", "种子 9；搭配：虎头帽 + 格纹风衣 + 小灯笼 + 蹦跳"),
                    ("client/src/services/plazaStore.ts:142", "钟声一响，好运开张，祝最爱的爸妈身体倍儿棒，体测长跑轻松跑完！", "种子 10；搭配：安全帽 + 棒球夹克 + 笔记本 + 蹦迪"),
                    ("client/src/services/plazaStore.ts:156", "复习周来临之前，祝同班的每一位同学复习全押中，考的都会，蒙的全对！", "种子 11；搭配：嫩芽 + 云朵斗篷 + 仙女棒 + 蹦跳"),
                    ("client/src/services/plazaStore.ts:170", "2027 新副本已开启，祝高中时的老同学灵感爆棚，比赛项目一路拿奖！", "种子 12；搭配：学士帽 + 飞行翼包 + 键盘 + 祥云"),
                    ("client/src/services/plazaStore.ts:184", "辞旧迎新，冲鸭！祝认真生活的自己吃遍食堂每个窗口都不长肉！", "种子 13；搭配：二进雉 + 格纹风衣 + 拿铁 + 乖巧站"),
                    ("client/src/services/plazaStore.ts:198", "在攻城狮游园会的今天，祝晚会现场的所有朋友锦鲤附体，今晚抽奖必中特等奖！", "种子 14；搭配：虎头帽 + 星焰披风 + 小灯笼 + 扫帚"),
                ],
            },
        ],
    },
    {
        "code": "FILT",
        "title": "敏感词库",
        "intro": "前后端各维护一份完全相同的敏感词表，命中即拦截并提示。两处必须同步修改；词表较短，容易误伤或漏拦，建议上线前复核。",
        "sections": [
            {
                "title": "词表（前后端同源）",
                "items": [
                    ("client/src/utils/sensitiveFilter.ts:11", "傻逼、妈的、草泥马、去死、滚蛋、智障、垃圾学院、删库跑路、法轮、色情、赌博、代考、作弊、加微领红包、兼职刷单、fuck、shit、bitch、asshole", "前端词库（19 个）；⚠️「垃圾学院」可能误伤对学院的正常吐槽，建议复核"),
                    ("server/src/validation.mjs:57", "傻逼、妈的、草泥马、去死、滚蛋、智障、垃圾学院、删库跑路、法轮、色情、赌博、代考、作弊、加微领红包、兼职刷单、fuck、shit、bitch、asshole", "后端词库（19 个），与前端保持一致"),
                ],
            },
        ],
    },
    {
        "code": "NICK",
        "title": "随机昵称词池",
        "intro": "「随机」昵称由 4 个词池组合生成：场景 + 连接符 + 风格 + 主语，共 105 × 2 × 105 × 120 ≈ 264.6 万种组合。词池只影响随机结果，不直接作为固定文案展示。",
        "sections": [
            {
                "title": "四个词池（client/src/utils/randomNickname.ts）",
                "items": [
                    ("client/src/utils/randomNickname.ts:7", "跨年、新春、迎春、贺岁、除夕、零点、初雪、烟火、灯火、星河、银河、极光、晚风、清风、流光、暮色、朝霞、晨光、星夜、月色、燕园、未名、博雅、春风、暖冬、瑞雪、红灯、金箔、祥云、锦绣、福运、鸿运、吉星、桃源、云端、逐风、踏云、御风、星际、赛博、量子、光年、奇迹、魔法、奇幻、童话、元宵、盛世、华灯、冰糖、琥珀、琉璃、赤焰、绯红、鎏金、碎金、暖阳、微风、晴空、碧海、苍穹、深空、漫游、炽热、明月、星芒、霜华、玉露、松间、竹影、花间、灯下、湖畔、檐下、山海、千灯、万象、繁星、微光、破晓、拂晓、日暮、仲冬、早春、新岁、嘉年、招财、满福、顺遂、如意、欢喜、长安、星辰、云海、天际、月光、春宵、烟霞、紫霞、红梅、青岚、晴雪、晴岚、金桂、灯海", "场景 / 氛围修饰词，共 105 个"),
                    ("client/src/utils/randomNickname.ts:21", "暴走、软萌、超甜、酷飒、呆萌、迷糊、闪亮、发光、满格、快乐、自由、温柔、热烈、元气、蓬松、香甜、微醺、轻盈、灵动、飒爽、傲娇、憨憨、皮皮、乖巧、机智、全能、无敌、幸运、欧皇、锦鲤、学霸、卷王、摸鱼、躺赢、干饭、熬夜、早八、蹦迪、追风、冲浪、起飞、暴富、发财、顺心、开挂、满分、全糖、少冰、奶盖、芋泥、芝士、抹茶、焦糖、蜜桃、青提、草莓、芒果、椰椰、橘子、柠檬、桂花、梅子、红豆、栗子、曲奇、布丁、泡泡、棉花、云朵、毛绒、丝绒、冰晶、星尘、闪电、火箭、飞驰、摇摆、蹦跳、漫步、微笑、眨眼、害羞、期待、惊喜、沉思、优雅、从容、潇洒、拉风、高能、炫彩、璀璨、软糯、酥脆、滚烫、暖呼、清甜、飒气、俏皮、鲜活、甜酷、松弛、雀跃、明媚、炽烈", "性格 / 风格修饰词，共 105 个"),
                    ("client/src/utils/randomNickname.ts:35", "小狮子、攻城狮、二进雉、小锦鲤、小老虎、小奶猫、小橘猫、柴犬、小企鹅、小熊猫、小狐狸、小兔子、小海豹、小恐龙、小浣熊、小刺猬、小水獭、小考拉、小羊驼、小仓鼠、小柯基、小柴犬、小飞象、小鲸鱼、小海豚、小火龙、独角兽、小精灵、小巫师、魔法师、宇航员、领航员、飞行员、探险家、旅行者、梦想家、发明家、建筑师、工程师、程序员、设计师、艺术家、音乐家、写诗人、吟游者、追光者、逐梦人、守夜人、点灯人、许愿官、倒数官、巡游官、气氛组、大赢家、滑板手、吉他手、鼓手、主唱、舞林王、蹦迪王、干饭王、糖葫芦、烤冷面、煎饼侠、奶茶控、咖啡师、甜品师、小笼包、汤圆、饺子、年糕、蛋挞、泡芙、可颂、麻薯、团子、软糖、布朗尼、小星星、小月亮、小太阳、小彗星、小流星、小彩云、小灯笼、小烟花、小福星、小财神、小福娃、小状元、小书生、小侠客、小剑客、小骑士、小船长、小队长、小团长、小班长、小学长、小学姐、小萌新、小伙伴、小天才、小机灵、小迷糊、小可爱、小甜心、小宇宙、小星球、小火箭、小飞船、小风车、小纸鹤、小铃铛、小风铃、小嫩芽、小花朵、小雪人、小福狮、招财狮", "主语 / 身份词，共 120 个"),
                    ("client/src/utils/randomNickname.ts:50", "（空串）、的", "连接符：不加连接词，或加「的」；位于风格词与主语之间"),
                ],
            },
        ],
    },
]

# ---------------------------------------------------------------- 校验辅助
# 这些条目是「动态拼接」「多行列表」「组合字」等，无法用单行原文直接比对
SKIP_VERIFY_LOCS = {
    "client/src/components/BlindBoxModal.tsx:224",
    "client/src/pages/HomePage.tsx:463",
    "client/src/pages/WorkshopPage.tsx:767",
    "client/src/pages/WorkshopPage.tsx:802",
    "client/src/components/three/LionAvatar3D.tsx:50",
    "client/src/pages/AdminPage.tsx:402",
    "client/src/utils/posterGenerator.ts:1502",
    "client/src/utils/posterGenerator.ts:1595",
    "client/src/utils/posterGenerator.ts:1606",
    "client/src/utils/sensitiveFilter.ts:11",
    "server/src/validation.mjs:57",
    "client/src/utils/quizResolver.ts:27",
    "client/src/utils/nicknameHash.ts:13",
    "client/src/utils/randomNickname.ts:7",
    "client/src/utils/randomNickname.ts:21",
    "client/src/utils/randomNickname.ts:35",
    "client/src/utils/randomNickname.ts:50",
}


def normalize(text: str) -> str:
    return (
        text.replace("&nbsp;", "")
        .replace("\u00a0", "")
        .replace(" ", "")
        .replace("\t", "")
    )


def iter_items():
    """按模块顺序产出 (module, section, item, global_index)。"""
    idx = 0
    for module in MODULES:
        for section in module["sections"]:
            for item in section["items"]:
                idx += 1
                yield module, section, item, idx


def resolve_locations():
    """源码改动后，按原文把行号修正到最近的匹配行（多行列表/动态占位符除外）。"""
    cache = {}
    for module in MODULES:
        for section in module["sections"]:
            resolved = []
            for item in section["items"]:
                loc, text, note = item[0], item[1], item[2]
                if loc in SKIP_VERIFY_LOCS:
                    resolved.append((loc, text, note))
                    continue
                path_s, _, line_s = loc.rpartition(":")
                if not line_s.isdigit():
                    resolved.append((loc, text, note))
                    continue
                path = ROOT / path_s
                if path not in cache:
                    cache[path] = path.read_text(encoding="utf-8").splitlines()
                lines = cache[path]
                anchor = text.split("{")[0].strip()
                if len(anchor) < 2:
                    resolved.append((loc, text, note))
                    continue
                old_line = int(line_s)
                candidates = [
                    idx + 1
                    for idx, line in enumerate(lines)
                    if normalize(anchor) in normalize(line)
                ]
                if not candidates:
                    resolved.append((loc, text, note))
                    continue
                best = min(candidates, key=lambda n: abs(n - old_line))
                resolved.append((f"{path_s}:{best}", text, note))
            section["items"] = resolved


def verify_sources():
    cache = {}
    problems = []
    for module, section, item, _ in iter_items():
        loc, text = item[0], item[1]
        if loc in SKIP_VERIFY_LOCS:
            continue
        anchor = text.split("{")[0].strip()
        if len(anchor) < 2:
            continue
        path_s, _, line_s = loc.rpartition(":")
        if not line_s.isdigit():
            problems.append((loc, text, "位置缺少行号"))
            continue
        path = ROOT / path_s
        if path not in cache:
            if not path.exists():
                problems.append((loc, text, "文件不存在"))
                continue
            cache[path] = path.read_text(encoding="utf-8").splitlines()
        lines = cache[path]
        n = int(line_s)
        if n < 1 or n > len(lines):
            problems.append((loc, text, "行号越界"))
            continue
        if normalize(anchor) not in normalize(lines[n - 1]):
            problems.append((loc, text, f"第 {n} 行未找到该文案"))
    return problems


def module_counts():
    rows = []
    for module in MODULES:
        n = sum(len(s["items"]) for s in module["sections"])
        rows.append((module["code"], module["title"], n, len(module["sections"])))
    return rows


# ---------------------------------------------------------------- Markdown
def render_markdown(total: int, sec_total: int) -> str:
    today = "2026-12-13"
    out = []
    out.append("# 2027 攻城狮游园会 · 全站文案清单")
    out.append("")
    out.append(
        f"> 生成时间：{today}　｜　共 **{total}** 条文案，分布在 **{len(MODULES)}** 个模块 / **{sec_total}** 个小节。"
    )
    out.append(
        "> 用途：逐条核对、批注与改写。每条都标注了「文件:行号」，可直接定位源码；括号内为动态占位符的已在说明中注明。"
    )
    out.append("")
    out.append("## 一、使用说明")
    out.append("")
    out.append("1. **表格列含义**：编号（本清单唯一 ID）、位置（文件:行号）、原文（页面上实际显示的文字）、说明（触发场景 / 字数限制 / 关联关系）。")
    out.append("2. **占位符**：`{昵称}`、`{N}`、`{气运词}` 等是运行时拼进去的内容，不是可修改的固定文案。")
    out.append("3. **动态文案**：如「2027 新年形象查收 · 1 / 4」「第 1 / 6 题」「待审 3」，模板在源码里，数字由数据决定。")
    out.append("4. **改完怎么生效**：改 `client/` 下的源码后，开发环境热更新；正式环境需重新构建前端。改 `server/` 下文案需重启后端。")
    out.append("5. 建议先看「二、审核重点」，再看「三、文案集中修改入口」，最后按模块逐条过。")
    out.append("6. **统计范围**：前端 5 个页面（首页 / 工坊 / 猜歌 / 广场 / 后台）+ 盲盒弹窗 + 分享海报 + 3D 场景贴图 + 后端校验提示；不含 README、部署说明等项目文档。")
    out.append("")

    out.append("## 二、审核重点（建议优先确认）")
    out.append("")
    highlights = [
        ("猜歌题库已整体换代", "线上猜歌重构为「四大玩法 + 21 道音频题」，03 词曲错位、04 只字寻音只保留在现场，原有 6 道占位题（规则里写答案、音频为空）已全部移除。题库、音频与线上规则见《线上猜歌题库与规则.md》，新增文案集中在 SONG 模块。"),
        ("03/04 只在线下", "线上题库只保留 01 听音识曲、02 百变歌声、05 逆向旋律、06 循迹寻歌；词曲错位与只字寻音依赖演员/主持人，只在晚会现场进行，页面与配图里不应再出现这两类入口或说明。"),
        ("海报二维码不可扫", "海报右下「扫码加入 2027 攻城狮游园会」旁的二维码由哈希随机绘制，并非真实二维码；要么换成真二维码，要么改文案（见 POSTER-22）。"),
        ("昵称没有露出", "当前实现出于隐私考虑：广场气泡只显示祝福、海报也不绘制昵称。若活动希望展示昵称，需要同时改数据结构、绘制逻辑与隐私说明（见 PLAZA 模块）。"),
        ("同一件物品两套叫法", "首页浮窗为适配小卡片使用了短名（二进雉、小灯笼、仙女棒、热拿铁），工坊使用全名（呆萌二进雉、福字小灯笼等）。属有意压缩还是漏改，建议确认；若要统一品牌名，需同时改两处。"),
        ("大屏页面不存在", "首页第 06 幕叫「2027 晚会大屏亮相」，但当前前端只有首页/工坊/猜歌/广场/后台，没有 `/stage` 大屏页；相关表述需确认是否保留（见 HOME-16）。"),
        ("状态用词不一致", "后台按钮叫「审核不通过」，状态徽章只写「不通过」；列表筛选又用「不通过」。建议统一为「审核不通过 / 未通过」其中一种。"),
        ("敏感词误伤风险", "词库中「垃圾学院」会把正常的学院吐槽判为违规；祝福词库含「挂科」「早八」「熬夜」等校园梗，需确认晚会场合是否合适。"),
        ("长祝福会被截断", "祝福上限 50 字，但广场气泡最多 3 行、海报最多 4 行，超出会显示省略号；如需完整展示，建议把上限收到 30–36 字。"),
    ]
    for i, (title, desc) in enumerate(highlights, 1):
        out.append(f"{i}. **{title}**：{desc}")
    out.append("")

    out.append("## 三、文案集中修改入口（改这些文件覆盖 90% 文案）")
    out.append("")
    out.append("| 文件 | 负责的文案 | 影响范围 |")
    out.append("| :--- | :--- | :--- |")
    entries = [
        ("client/src/config/avatarOptions.ts", "38 个形象选项名称/描述、3 道问答、6 类祝福词库、年度称号规则、随机昵称", "首页 / 工坊 / 弹窗 / 海报 / 后台"),
        ("client/src/pages/HomePage.tsx", "首页主视觉、六幕浮窗、15 个试穿选项与祝福示例、底部进度条", "首页"),
        ("client/src/pages/WorkshopPage.tsx", "工坊步骤、昵称/祝福、提交按钮、海报弹窗", "定制工坊"),
        ("client/src/components/BlindBoxModal.tsx", "四步问答流程、出金动画、弹窗按钮", "盲盒弹窗"),
        ("client/src/pages/GuessSongPage.tsx", "猜歌页头、四大玩法选择、题目卡、答题反馈、许愿池、3D 舞台提示", "新年猜歌"),
        ("client/src/components/guessSong/", "分玩法交互文案：关键词与第二阶段、音频播放器", "新年猜歌"),
        ("client/src/config/guessSongData.ts", "四大玩法名称与规则、21 道题的答案/线索、称号阶梯", "新年猜歌"),
        ("client/src/pages/PlazaPage.tsx", "广场 HUD、跟随/显示祝福/换一批、空状态提示", "游园广场"),
        ("client/src/pages/AdminPage.tsx", "后台登录、统计、筛选、审核卡片、弹窗", "管理后台"),
        ("client/src/utils/posterGenerator.ts", "海报全部绘制文字（标题、编号、贺笺、二维码区）", "分享海报"),
        ("client/src/utils/sensitiveFilter.ts + server/src/validation.mjs", "敏感词表与校验提示（两份需同步）", "全站提交"),
        ("client/index.html + client/src/components/Navbar.tsx", "浏览器标题、站点名、导航", "全站"),
    ]
    for path, content, scope in entries:
        out.append(f"| `{path}` | {content} | {scope} |")
    out.append("")
    out.append("> 温馨提示：像「春信寄未名 丁未启华章」这类主题句在海报、猜歌页、盲盒弹窗、祝福词库中多处复用，改动时请全库搜索，避免只改一处。")
    out.append("")

    out.append("## 四、模块导航")
    out.append("")
    out.append("| # | 模块 | 条目数 | 小节数 |")
    out.append("| ---: | :--- | ---: | ---: |")
    for i, (code, title, n, s) in enumerate(module_counts(), 1):
        out.append(f"| {i} | {title}（{code}） | {n} | {s} |")
    out.append(f"| — | **合计** | **{total}** | **{sec_total}** |")
    out.append("")

    for mi, module in enumerate(MODULES, 1):
        out.append(f"## {mi}. {module['title']}（{module['code']}）")
        out.append("")
        out.append(module["intro"])
        out.append("")
        for si, section in enumerate(module["sections"], 1):
            out.append(f"### {mi}.{si} {section['title']}")
            out.append("")
            long_form = any(len(it[1]) > 160 for it in section["items"])
            if long_form:
                for it in section["items"]:
                    loc, text, note, item_id = it[0], it[1], it[2], it[3]
                    out.append(f"- **{item_id}**　`{loc}`")
                    out.append(f"  - **原文**：{text}")
                    out.append(f"  - **说明**：{note}")
                out.append("")
                continue
            out.append("| 编号 | 位置 | 原文 | 说明 |")
            out.append("| :--- | :--- | :--- | :--- |")
            for it in section["items"]:
                loc, text, note = it[0], it[1], it[2]
                out.append(f"| {it[3] if len(it) > 3 else ''} | `{loc}` | {text} | {note} |")
            out.append("")
    return "\n".join(out) + "\n"


# ---------------------------------------------------------------- Excel
def render_xlsx(path: Path, total: int, sec_total: int):
    wb = Workbook()
    ws = wb.active
    ws.title = "文案总表"

    headers = ["编号", "模块", "小节", "文件位置", "原文", "说明 / 备注", "字数", "修改建议", "审核结论"]
    ws.append(headers)

    head_fill = PatternFill("solid", fgColor="7F1D1D")
    head_font = Font(name="微软雅黑", bold=True, color="FFFFFF", size=10)
    thin = Side(style="thin", color="E7C9C9")
    border = Border(left=thin, right=thin, top=thin, bottom=thin)

    for col, _ in enumerate(headers, 1):
        cell = ws.cell(row=1, column=col)
        cell.fill = head_fill
        cell.font = head_font
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = border
    ws.row_dimensions[1].height = 26

    band = PatternFill("solid", fgColor="FDF6F3")
    body_font = Font(name="微软雅黑", size=10)
    for module, section, item, _ in iter_items():
        loc, text, note = item[0], item[1], item[2]
        item_id = item[3] if len(item) > 3 else ""
        ws.append([item_id, module["title"], section["title"], loc, text, note, len(text), "", ""])

    last_row = ws.max_row
    for r in range(2, last_row + 1):
        for c in range(1, len(headers) + 1):
            cell = ws.cell(row=r, column=c)
            cell.font = body_font
            cell.border = border
            cell.alignment = Alignment(
                vertical="top",
                wrap_text=c in (2, 3, 4, 5, 6, 8),
                horizontal="center" if c in (1, 7, 9) else "left",
            )
            if r % 2 == 0:
                cell.fill = band
        text_len = max(len(str(ws.cell(row=r, column=5).value or "")), len(str(ws.cell(row=r, column=6).value or "")))
        est_lines = max(1, (text_len + 25) // 26)
        ws.row_dimensions[r].height = min(165, 15 + 14 * (est_lines - 1))

    widths = {"A": 12, "B": 20, "C": 24, "D": 44, "E": 58, "F": 52, "G": 7, "H": 36, "I": 14}
    for col, width in widths.items():
        ws.column_dimensions[col].width = width
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = f"A1:I{last_row}"

    dv = DataValidation(type="list", formula1='"待审核,通过,待修改,新增,删除"', allow_blank=True)
    dv.error = "请从下拉列表中选择"
    dv.errorTitle = "审核结论"
    ws.add_data_validation(dv)
    dv.add(f"I2:I{last_row}")

    # 统计页
    stat = wb.create_sheet("统计")
    stat.append(["模块编号", "模块名称", "条目数", "小节数"])
    for cell in stat[1]:
        cell.fill = head_fill
        cell.font = head_font
        cell.alignment = Alignment(horizontal="center", vertical="center")
    for code, title, n, s in module_counts():
        stat.append([code, title, n, s])
    stat.append(["", "合计", total, sec_total])
    for r in range(2, stat.max_row + 1):
        for c in range(1, 5):
            stat.cell(row=r, column=c).font = body_font
            stat.cell(row=r, column=c).border = border
            if c in (3, 4):
                stat.cell(row=r, column=c).alignment = Alignment(horizontal="center")
    stat.column_dimensions["A"].width = 12
    stat.column_dimensions["B"].width = 34
    stat.column_dimensions["C"].width = 10
    stat.column_dimensions["D"].width = 10
    stat.freeze_panes = "A2"

    # 说明页
    note = wb.create_sheet("说明")
    note_lines = [
        ("2027 攻城狮游园会 · 全站文案审核表", True),
        ("", False),
        ("生成时间：2026-12-11", False),
        (f"条目总数：{total} 条，覆盖 {len(MODULES)} 个模块、{sec_total} 个小节。", False),
        ("", False),
        ("使用方法：", True),
        ("1. 在「文案总表」中筛选模块或小节，逐条核对「原文」。", False),
        ("2. 「修改建议」列填写希望改成的新文案；「审核结论」列用下拉选择：待审核 / 通过 / 待修改 / 新增 / 删除。", False),
        ("3. 定稿后按「文件位置」回到源码修改；括号中的动态部分（如 {昵称}、{N}）由程序拼接，不需要改。", False),
        ("4. 同一句主题文案可能出现在多处（尤其「春信寄未名 丁未启华章」），修改前请全库搜索。", False),
        ("", False),
        ("优先审核项：", True),
        ("· 猜歌 6 条规则里直接写着答案，建议删除括号内答案。", False),
        ("· 海报二维码为装饰图形，无法扫描，但文案写「扫码加入」。", False),
        ("· 广场气泡与海报均不展示昵称，与「填写昵称」的预期存在落差。", False),
        ("· 猜歌音频文件全部为空，页面播放为无声演示进度条。", False),
        ("· 首页与工坊对同一物品使用了两套名称，建议统一。", False),
        ("· 「2027 晚会大屏」页当前不存在，相关表述需确认。", False),
        ("", False),
        ("字数说明：「字数」按字符数统计（含标点），可用于核对昵称 16 字、祝福 50 字等限制。", False),
    ]
    for text, bold in note_lines:
        note.append([text])
        cell = note.cell(row=note.max_row, column=1)
        cell.font = Font(name="微软雅黑", size=11, bold=bold)
        cell.alignment = Alignment(vertical="top", wrap_text=True)
    note.column_dimensions["A"].width = 100

    wb.save(path)


def main():
    resolve_locations()
    problems = verify_sources()

    # 按模块内部顺序回填编号
    for module in MODULES:
        n = 0
        for section in module["sections"]:
            new_items = []
            for item in section["items"]:
                n += 1
                new_items.append((item[0], item[1], item[2], f"{module['code']}-{n:02d}"))
            section["items"] = new_items

    total = sum(len(s["items"]) for m in MODULES for s in m["sections"])
    sec_total = sum(len(m["sections"]) for m in MODULES)

    md_path = ROOT / "网站文案总表.md"
    xlsx_path = ROOT / "网站文案审核表.xlsx"
    md_path.write_text(render_markdown(total, sec_total), encoding="utf-8")
    render_xlsx(xlsx_path, total, sec_total)

    print(f"条目总数: {total}，模块: {len(MODULES)}，小节: {sec_total}")
    print(f"Markdown: {md_path}")
    print(f"Excel   : {xlsx_path}")
    if problems:
        print(f"\n[校验] 发现 {len(problems)} 处位置/原文不一致：")
        for loc, text, why in problems:
            print(f"  - {loc} | {text[:34]} | {why}")
    else:
        print("\n[校验] 全部条目均能在标注行号处找到对应原文。")


if __name__ == "__main__":
    main()




