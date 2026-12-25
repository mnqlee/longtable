// The Long Table: places and questions. Loaded before core.js.

const CITIES = [
  ["Kiritimati", "Pacific/Kiritimati"], ["Apia", "Pacific/Apia"], ["Nuku\u02BBalofa", "Pacific/Tongatapu"],
  ["Auckland", "Pacific/Auckland"], ["Suva", "Pacific/Fiji"], ["Honiara", "Pacific/Guadalcanal"],
  ["Noum\u00E9a", "Pacific/Noumea"], ["Sydney", "Australia/Sydney"], ["Port Moresby", "Pacific/Port_Moresby"],
  ["Darwin", "Australia/Darwin"], ["Tokyo", "Asia/Tokyo"], ["Seoul", "Asia/Seoul"], ["Pyongyang", "Asia/Pyongyang"],
  ["Manila", "Asia/Manila"], ["Shanghai", "Asia/Shanghai"], ["Perth", "Australia/Perth"], ["Singapore", "Asia/Singapore"],
  ["Ulaanbaatar", "Asia/Ulaanbaatar"], ["Jakarta", "Asia/Jakarta"], ["Bangkok", "Asia/Bangkok"],
  ["Ho Chi Minh City", "Asia/Ho_Chi_Minh", "Asia/Saigon"], ["Yangon", "Asia/Yangon", "Asia/Rangoon"],
  ["Dhaka", "Asia/Dhaka"], ["Almaty", "Asia/Almaty"], ["Kathmandu", "Asia/Kathmandu", "Asia/Katmandu"],
  ["Delhi", "Asia/Kolkata", "Asia/Calcutta"], ["Colombo", "Asia/Colombo"], ["Lahore", "Asia/Karachi"],
  ["Tashkent", "Asia/Tashkent"], ["Kabul", "Asia/Kabul"], ["Dubai", "Asia/Dubai"], ["Tehran", "Asia/Tehran"],
  ["Nairobi", "Africa/Nairobi"], ["Addis Ababa", "Africa/Addis_Ababa"], ["Baghdad", "Asia/Baghdad"],
  ["Riyadh", "Asia/Riyadh"], ["Moscow", "Europe/Moscow"], ["Istanbul", "Europe/Istanbul"],
  ["Kyiv", "Europe/Kyiv", "Europe/Kiev"], ["Cairo", "Africa/Cairo"], ["Tel Aviv", "Asia/Jerusalem"],
  ["Ramallah", "Asia/Hebron"], ["Beirut", "Asia/Beirut"], ["Athens", "Europe/Athens"],
  ["Johannesburg", "Africa/Johannesburg"], ["Kinshasa", "Africa/Kinshasa"], ["Lagos", "Africa/Lagos"],
  ["Algiers", "Africa/Algiers"], ["Warsaw", "Europe/Warsaw"], ["Stockholm", "Europe/Stockholm"],
  ["Berlin", "Europe/Berlin"], ["Rome", "Europe/Rome"], ["Paris", "Europe/Paris"], ["Madrid", "Europe/Madrid"],
  ["London", "Europe/London"], ["Dublin", "Europe/Dublin"], ["Lisbon", "Europe/Lisbon"],
  ["Casablanca", "Africa/Casablanca"], ["Accra", "Africa/Accra"], ["Dakar", "Africa/Dakar"],
  ["Reykjav\u00EDk", "Atlantic/Reykjavik"], ["Praia", "Atlantic/Cape_Verde"],
  ["Fernando de Noronha", "America/Noronha"], ["Nuuk", "America/Nuuk", "America/Godthab"],
  ["S\u00E3o Paulo", "America/Sao_Paulo"], ["Buenos Aires", "America/Argentina/Buenos_Aires", "America/Buenos_Aires"],
  ["Santiago", "America/Santiago"], ["La Paz", "America/La_Paz"], ["Caracas", "America/Caracas"],
  ["Halifax", "America/Halifax"], ["Bogot\u00E1", "America/Bogota"], ["Lima", "America/Lima"],
  ["Havana", "America/Havana"], ["New York", "America/New_York"], ["Toronto", "America/Toronto"],
  ["Chicago", "America/Chicago"], ["Mexico City", "America/Mexico_City"], ["Guatemala City", "America/Guatemala"],
  ["Denver", "America/Denver"], ["Los Angeles", "America/Los_Angeles"], ["Vancouver", "America/Vancouver"],
  ["Anchorage", "America/Anchorage"], ["Rikitea", "Pacific/Gambier"], ["Honolulu", "Pacific/Honolulu"],
  ["Pago Pago", "Pacific/Pago_Pago"]
];

// The day, cut into the moments most households share. from/to are local clock hours.
const MOMENTS = [
  { key: "wake",      from: 5.5,  to: 7 },
  { key: "breakfast", from: 7,    to: 8.5 },
  { key: "morning",   from: 8.5,  to: 12 },
  { key: "midday",    from: 12,   to: 13.5 },
  { key: "afternoon", from: 13.5, to: 17 },
  { key: "home",      from: 17,   to: 18 },
  { key: "table",     from: 18,   to: 20 },
  { key: "stories",   from: 20,   to: 21.5 },
  { key: "asleep",    from: 21.5, to: 5.5 }
];

// One question a day. The server picks which one (by number) so both tables at a dinner get the same question.
// q is the grown-up wording, k is the wording for little ones. Both lists must stay 42 long and in the same order.
// A person who speaks the language should review any list before it goes in front of families.
const QUESTION_SHIFT = 21;
const QUESTION_TEXT = {
  en: [
    { q: "What is something our family does that you want to keep doing forever?", k: "What is your favorite thing we do together?" },
    { q: "What smell means home to you?", k: "What does home smell like on the best days?" },
    { q: "Who taught you something you still use every day?", k: "Who taught you how to do something you are good at?" },
    { q: "What food would you cook for a stranger to show them who we are?", k: "What food should we make for a brand new friend?" },
    { q: "What song did someone sing to you when you were small?", k: "What song do you like someone to sing to you?" },
    { q: "When did a stranger last show you kindness?", k: "When was someone you did not know nice to you?" },
    { q: "What did your grandparents\u2019 generation know how to do that we are forgetting?", k: "What can older people do that you want to learn?" },
    { q: "What were you afraid of that turned out fine?", k: "What was scary at first and then turned out okay?" },
    { q: "Where is the farthest place on Earth that you have a friend?", k: "Which of your friends lives the farthest away?" },
    { q: "What do you hope is true about the world fifty years from now?", k: "What do you hope the world is like when you are old?" },
    { q: "What game did you play as a kid that needs nothing but people?", k: "What game can we play with no toys at all?" },
    { q: "What word from another language do you wish we had?", k: "What is the best word you know in another language?" },
    { q: "Who do you wish was at this table tonight, and what would they say?", k: "Who do you wish was eating with us tonight?" },
    { q: "What is the bravest thing you have seen someone do?", k: "What is the bravest thing you have ever seen?" },
    { q: "What do you think someone your age is doing right now on the other side of the world?", k: "What do you think a kid on the other side of the world is doing right now?" },
    { q: "What was the best meal of your life, and who was there?", k: "What is the yummiest thing you ever ate, and who was with you?" },
    { q: "What is something you changed your mind about?", k: "What did you not like before that you like now?" },
    { q: "What is one rule every family on Earth should have?", k: "What is one rule every family should have?" },
    { q: "When did you last laugh so hard it hurt?", k: "What made you laugh the hardest?" },
    { q: "What do you imagine dinner is like in a country you have never visited?", k: "What do you think dinner is like in a faraway country?" },
    { q: "What is something small that people argue about and should not?", k: "What is something silly that people fight about?" },
    { q: "What job do you think is the hardest, and who do you know that does it?", k: "What job looks really hard to you?" },
    { q: "What can you do now that you could not do a year ago?", k: "What can you do now that you could not do when you were smaller?" },
    { q: "What makes a place feel like yours?", k: "What makes your favorite spot feel like yours?" },
    { q: "What do you eat at your house when someone is sick?", k: "What do you eat when you are sick?" },
    { q: "What story about our family should never be forgotten?", k: "What story about our family do you want to hear again?" },
    { q: "How does your family celebrate a birthday?", k: "What is the best part of a birthday at our house?" },
    { q: "What do you wish people older or younger than you understood about your age?", k: "What do you wish grown-ups understood about kids?" },
    { q: "What is the most beautiful thing you have seen outdoors?", k: "What is the prettiest thing you have seen outside?" },
    { q: "What small thing made today a good day?", k: "What was the best little thing about today?" },
    { q: "Who is very different from you and still someone you admire?", k: "Who is different from you that you think is great?" },
    { q: "What have you made with your own hands that you are proud of?", k: "What did you make all by yourself?" },
    { q: "What is the first thing you can remember?", k: "What is the oldest thing you remember?" },
    { q: "What would you put in a box for a family opening it a hundred years from now?", k: "What would you put in a treasure box for kids in the future?" },
    { q: "When is it hardest to say sorry?", k: "When is it hard to say sorry?" },
    { q: "What tradition would you invent for our family?", k: "What new thing should our family do every year?" },
    { q: "What does breakfast look like at your house?", k: "What is your favorite breakfast?" },
    { q: "What place have you never seen and feel connected to anyway?", k: "What faraway place do you feel close to, even though you have never been there?" },
    { q: "What is something every person on Earth has in common with you?", k: "What is something every kid in the world likes?" },
    { q: "What is a mistake you are glad you made?", k: "What did you learn from an oops?" },
    { q: "Whose cooking do you miss?", k: "Whose food do you miss?" },
    { q: "What are you looking forward to?", k: "What are you excited about?" }
  ],
  es: [
    { q: "¿Qué cosa hace nuestra familia que quieres seguir haciendo para siempre?", k: "¿Qué es lo que más te gusta que hagamos juntos?" },
    { q: "¿Qué olor te hace sentir en casa?", k: "¿A qué huele nuestra casa en los mejores días?" },
    { q: "¿Quién te enseñó algo que todavía usas todos los días?", k: "¿Quién te enseñó a hacer algo que te sale muy bien?" },
    { q: "¿Qué comida le prepararías a un desconocido para mostrarle quiénes somos?", k: "¿Qué comida deberíamos prepararle a un amigo nuevo?" },
    { q: "¿Qué canción te cantaban en tu infancia?", k: "¿Qué canción te gusta que te canten?" },
    { q: "¿Cuándo fue la última vez que un desconocido fue amable contigo?", k: "¿Cuándo fue amable contigo alguien que no conocías?" },
    { q: "¿Qué sabía hacer la generación de tus abuelos que se nos está olvidando?", k: "¿Qué saben hacer las personas mayores que tú quieres aprender?" },
    { q: "¿A qué le tenías miedo que al final salió bien?", k: "¿Qué te daba miedo al principio y luego salió bien?" },
    { q: "¿Cuál es el lugar más lejano del mundo donde tienes un amigo?", k: "¿Cuál de tus amigos vive más lejos?" },
    { q: "¿Cómo esperas que sea el mundo dentro de cincuenta años?", k: "¿Cómo te gustaría que fuera el mundo cuando seas mayor?" },
    { q: "¿Qué juego de tu infancia no necesitaba nada más que gente?", k: "¿A qué podemos jugar sin ningún juguete?" },
    { q: "¿Qué palabra de otro idioma te gustaría que tuviéramos?", k: "¿Cuál es la mejor palabra que sabes en otro idioma?" },
    { q: "¿Quién te gustaría que estuviera en esta mesa esta noche, y qué diría?", k: "¿Quién te gustaría que cenara con nosotros esta noche?" },
    { q: "¿Qué es lo más valiente que has visto hacer a alguien?", k: "¿Qué es lo más valiente que has visto?" },
    { q: "¿Qué crees que está haciendo ahora alguien de tu edad al otro lado del mundo?", k: "¿Qué crees que está haciendo ahora un niño o una niña al otro lado del mundo?" },
    { q: "¿Cuál fue la mejor comida de tu vida, y quién estaba ahí?", k: "¿Qué es lo más rico que has comido, y con quién estabas?" },
    { q: "¿Sobre qué has cambiado de opinión?", k: "¿Qué no te gustaba antes y ahora sí?" },
    { q: "¿Qué regla deberían tener todas las familias del mundo?", k: "¿Qué regla deberían tener todas las familias?" },
    { q: "¿Cuándo fue la última vez que te reíste tanto que te dolió?", k: "¿Qué te ha hecho reír más?" },
    { q: "¿Cómo te imaginas la cena en un país que nunca has visitado?", k: "¿Cómo crees que es la cena en un país muy lejano?" },
    { q: "¿Por qué cosa pequeña discute la gente sin que valga la pena?", k: "¿Por qué cosa tonta se pelea la gente?" },
    { q: "¿Qué trabajo te parece el más difícil, y a quién conoces que lo haga?", k: "¿Qué trabajo te parece muy difícil?" },
    { q: "¿Qué puedes hacer ahora que hace un año no podías?", k: "¿Qué puedes hacer ahora que antes no podías?" },
    { q: "¿Qué hace que un lugar se sienta tuyo?", k: "¿Qué hace que tu rincón favorito se sienta tuyo?" },
    { q: "¿Qué se come en su casa cuando alguien se enferma?", k: "¿Qué comes cuando te enfermas?" },
    { q: "¿Qué historia de nuestra familia no debería olvidarse nunca?", k: "¿Qué historia de nuestra familia quieres volver a escuchar?" },
    { q: "¿Cómo celebra su familia un cumpleaños?", k: "¿Qué es lo mejor de un cumpleaños en nuestra casa?" },
    { q: "¿Qué te gustaría que las personas mayores o menores que tú entendieran de tu edad?", k: "¿Qué te gustaría que los adultos entendieran de los niños?" },
    { q: "¿Qué es lo más hermoso que has visto al aire libre?", k: "¿Qué es lo más bonito que has visto afuera?" },
    { q: "¿Qué cosa pequeña hizo que hoy fuera un buen día?", k: "¿Qué fue lo mejor de hoy?" },
    { q: "¿A quién admiras aunque sea muy diferente a ti?", k: "¿Quién es diferente a ti y te parece genial?" },
    { q: "¿Qué has hecho con tus propias manos que te da orgullo?", k: "¿Qué hiciste sin ayuda de nadie?" },
    { q: "¿Qué es lo primero que recuerdas?", k: "¿Cuál es tu recuerdo más antiguo?" },
    { q: "¿Qué pondrías en una caja para una familia que la abra dentro de cien años?", k: "¿Qué pondrías en una caja del tesoro para los niños del futuro?" },
    { q: "¿Cuándo es más difícil pedir perdón?", k: "¿Cuándo es difícil pedir perdón?" },
    { q: "¿Qué tradición inventarías para nuestra familia?", k: "¿Qué cosa nueva debería hacer nuestra familia cada año?" },
    { q: "¿Cómo es el desayuno en su casa?", k: "¿Cuál es tu desayuno favorito?" },
    { q: "¿Con qué lugar que nunca has visto sientes una conexión?", k: "¿Qué lugar lejano sientes cerca, aunque nunca hayas ido?" },
    { q: "¿Qué tienes en común con todas las personas del mundo?", k: "¿Qué les gusta a todos los niños del mundo?" },
    { q: "¿Qué error te alegra haber cometido?", k: "¿Qué aprendiste de una equivocación?" },
    { q: "¿De quién extrañas la comida?", k: "¿La comida de quién extrañas?" },
    { q: "¿Qué esperas con ilusión?", k: "¿Qué te emociona?" }
  ]
};
const QUESTIONS = QUESTION_TEXT.en;     // core.js counts on this name

// Keys only. The words for each are in strings.js. The server knows the same keys.
const WISHES = [{ key: "peace" }, { key: "rest" }, { key: "laughter" }, { key: "courage" }, { key: "bread" }, { key: "welcome" }, { key: "healing" }, { key: "hope" }];
const REACTIONS = ["exactly", "close", "night", "seconds"];
const GIFT_KINDS = ["recipe", "word", "custom", "drawing", "wish"];
const REPORT_REASONS = ["contact", "unkind", "adult", "pressure", "other"];
const MOODS = [];
// Languages a table can write in. The app's own screens are in English and Spanish so far.
const TABLE_LANGS = [["en", "English"], ["es", "Espa\u00F1ol"], ["ja", "\u65E5\u672C\u8A9E"], ["fr", "Fran\u00E7ais"], ["pt", "Portugu\u00EAs"], ["de", "Deutsch"], ["it", "Italiano"],
  ["ko", "\uD55C\uAD6D\uC5B4"], ["zh", "\u4E2D\u6587"], ["tl", "Tagalog"], ["ar", "\u0627\u0644\u0639\u0631\u0628\u064A\u0629"], ["hi", "\u0939\u093F\u0928\u094D\u0926\u0940"], ["sw", "Kiswahili"],
  ["vi", "Ti\u1EBFng Vi\u1EC7t"], ["id", "Bahasa Indonesia"], ["tr", "T\u00FCrk\u00E7e"], ["pl", "Polski"], ["uk", "\u0423\u043A\u0440\u0430\u0457\u043D\u0441\u044C\u043A\u0430"], ["ru", "\u0420\u0443\u0441\u0441\u043A\u0438\u0439"], ["nl", "Nederlands"]];
