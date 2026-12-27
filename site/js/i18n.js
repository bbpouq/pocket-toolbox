import { L } from './tools/kit.js';

export const words = {
  brand: L('Pocket Toolbox', '口袋工具箱'),
  ask: L('Type it, paste it, convert it.', '输入或粘贴，即刻换算。'),
  placeholder: L('150 lb, 72 F, or paste some Base64', '150 lb、3 斤，或粘贴一段 Base64'),
  ready: L('Works offline', '可离线使用'),
  favorites: L('Favorites', '收藏'),
  recent: L('Recent', '最近使用'),
  found: L('Tools', '工具'),
  nothing: L('No tool matches that. Try a unit such as “5 kg” or a word such as “hash”.', '没有匹配的工具。可以试试“5 kg”或“哈希”。'),
  all: L('All tools', '全部工具'),
  favorite: L('Add to favorites', '收藏'),
  favorited: L('In favorites', '已收藏'),
  copy: L('Copy', '复制'),
  copied: L('Copied', '已复制'),
  cantCopy: L('Your browser blocked copying. Select the text instead.', '浏览器禁止复制，请手动选择文本。'),
  again: L('Generate again', '重新生成'),
  flip: L('Use result as input', '用结果作为输入'),
  png: L('Save as PNG', '保存为 PNG'),
  svg: L('Copy as SVG', '复制 SVG'),
  idle: L('The result shows here as you type.', '输入后结果会显示在这里。'),
  slow: L('That took too long, so I stopped it. A simpler pattern or shorter text will help.', '运行时间过长，已停止。请简化表达式或缩短文本。'),
  broken: L('Something went wrong in this tool.', '该工具出错了。'),
  update: L('A new version is ready.', '新版本已就绪。'),
  reload: L('Reload', '刷新'),
  makeQr: L('Make a QR code', '生成二维码'),
};

export const categories = {
  units: L('Units', '单位换算'), time: L('Time and dates', '时间与日期'), numbers: L('Numbers and colors', '数字与颜色'),
  encode: L('Encode and decode', '编码与解码'), generate: L('Hashes and generators', '哈希与生成'), text: L('Text and data', '文本与数据'), fun: L('Ciphers', '密码趣味'),
};
