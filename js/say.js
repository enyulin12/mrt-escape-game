// Everybody talks to the player, so the words follow who is playing.
export const who = {male: false};
const MEN = [['是不是我妹妹', '是不是我弟弟'], ['不是我妹妹', '不是我弟弟'], ['我的妹妹', '我的弟弟'], ['小姐～', '帥哥～'], ['小姐，借問', '帥哥，借問'], ['小姐，乾', '帥哥，乾'], ['小姐妳走路', '帥哥你走路'], ['阿姨對不起', '叔叔對不起'], ['阿姨妳', '叔叔你'], ['小姐', '先生'], ['妳', '你'], ['她', '他'], ['衣服和妝', '衣服和臉'], ['妝還在', '臉還很清爽'], ['妝花了', '臉髒了'], ['妝花掉', '臉變花'], ['妝容', '儀容']];
export const say = t => { if (!who.male || typeof t !== 'string') return t; for (const [a, b] of MEN) t = t.split(a).join(b); return t; };