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
    { q: "What food would you cook for a new friend to show them who we are?", k: "What food should we make for a brand new friend?" },
    { q: "What song did someone sing to you when you were small?", k: "What song do you like someone to sing to you?" },
    { q: "When did someone help you without being asked?", k: "When did someone help you without being asked?" },
    { q: "What did your grandparents\u2019 generation know how to do that we are forgetting?", k: "What can older people do that you want to learn?" },
    { q: "What were you afraid of that turned out fine?", k: "What was scary at first and then turned out okay?" },
    { q: "What is the weather like where you are today, and what do you do on a day like this?", k: "What is it like outside today?" },
    { q: "What do you hope children still do fifty years from now?", k: "What game or food should kids still have when you are old?" },
    { q: "What game did you play as a kid that needs nothing but people?", k: "What game can we play with no toys at all?" },
    { q: "What word or saying does your family use that outsiders would not understand?", k: "What funny word does our family say?" },
    { q: "What did your family have for dinner tonight, and who cooked it?", k: "What did we eat tonight? Who made it?" },
    { q: "What is the bravest thing you have seen someone do?", k: "What is the bravest thing you have ever seen?" },
    { q: "What does an ordinary day look like for you, from waking up to dinner?", k: "What do you do first when you wake up?" },
    { q: "What was the best meal of your life, and who was there?", k: "What is the yummiest thing you ever ate, and who was with you?" },
    { q: "What did you dislike once and love now?", k: "What did you not like before that you like now?" },
    { q: "What is one rule at your table?", k: "What is a rule at our table? Is it a good one?" },
    { q: "When did you last laugh so hard it hurt?", k: "What made you laugh the hardest?" },
    { q: "What time is dinner at your house, who sits where, and what do you eat with?", k: "Where do you sit at dinner? Who sits next to you?" },
    { q: "What does your family argue about that is actually funny?", k: "What silly thing do we argue about?" },
    { q: "What chore does nobody in your house want, and who ends up doing it?", k: "What job at home do you not like? Who does it?" },
    { q: "What can you do now that you could not do a year ago?", k: "What can you do now that you could not do when you were smaller?" },
    { q: "Where is your favorite spot at home, and what do you do there?", k: "Where is your favorite place to sit?" },
    { q: "What do you eat at your house when someone is sick?", k: "What do you eat when you are sick?" },
    { q: "What story about our family should never be forgotten?", k: "What story about our family do you want to hear again?" },
    { q: "What day of the year does your family look forward to most, and what is on the table?", k: "What is your favorite special day, and what do we eat?" },
    { q: "What is the best thing about being the age you are?", k: "What is the best thing about being the age you are?" },
    { q: "What is the most beautiful thing you have seen outdoors?", k: "What is the prettiest thing you have seen outside?" },
    { q: "What small thing made today a good day?", k: "What was the best little thing about today?" },
    { q: "What do you admire about someone at this table?", k: "What is something nice about the person next to you?" },
    { q: "What have you made with your own hands that you are proud of?", k: "What did you make all by yourself?" },
    { q: "What is the first thing you can remember?", k: "What is the very first thing you remember?" },
    { q: "What would you put in a box for a family opening it a hundred years from now?", k: "What would you put in a treasure box for kids in the future?" },
    { q: "What is the quick dinner your family makes when everyone is tired?", k: "What do we eat when everyone is tired?" },
    { q: "What tradition would you invent for our family?", k: "What new thing should our family do every year?" },
    { q: "What does breakfast look like at your house?", k: "What is your favorite breakfast?" },
    { q: "What is outside your window right now?", k: "What can you see from our window?" },
    { q: "What sound do you hear every day where you live?", k: "What sound do you hear every day?" },
    { q: "What is a mistake you are glad you made?", k: "What mistake taught you something?" },
    { q: "Whose cooking do you miss?", k: "Whose food do you miss?" },
    { q: "What are you looking forward to?", k: "What are you excited about?" }
  ],
  es: [
    { q: "¿Qué cosa hace nuestra familia que quieres seguir haciendo para siempre?", k: "¿Qué es lo que más te gusta que hagamos juntos?" },
    { q: "¿Qué olor te hace sentir en casa?", k: "¿A qué huele nuestra casa en los mejores días?" },
    { q: "¿Quién te enseñó algo que todavía usas todos los días?", k: "¿Quién te enseñó a hacer algo que te sale muy bien?" },
    { q: "¿Qué comida le prepararías a un amigo nuevo para mostrarle quiénes somos?", k: "¿Qué comida deberíamos prepararle a un amigo nuevo?" },
    { q: "¿Qué canción te cantaban en tu infancia?", k: "¿Qué canción te gusta que te canten?" },
    { q: "¿Cuándo te ayudó alguien sin que se lo pidieras?", k: "¿Cuándo te ayudó alguien sin que se lo pidieras?" },
    { q: "¿Qué sabía hacer la generación de tus abuelos que se nos está olvidando?", k: "¿Qué saben hacer las personas mayores que tú quieres aprender?" },
    { q: "¿A qué le tenías miedo que al final salió bien?", k: "¿Qué te daba miedo al principio y luego salió bien?" },
    { q: "¿Qué tiempo hace hoy donde están, y qué hacen en un día así?", k: "¿Cómo está el día afuera hoy?" },
    { q: "¿Qué esperas que los niños sigan haciendo dentro de cincuenta años?", k: "¿Qué juego o comida deberían seguir teniendo los niños cuando seas mayor?" },
    { q: "¿Qué juego de tu infancia no necesitaba nada más que gente?", k: "¿A qué podemos jugar sin ningún juguete?" },
    { q: "¿Qué palabra o dicho usa su familia que los de afuera no entenderían?", k: "¿Qué palabra chistosa dice nuestra familia?" },
    { q: "¿Qué cenó su familia esta noche, y quién lo cocinó?", k: "¿Qué comimos esta noche? ¿Quién lo hizo?" },
    { q: "¿Qué es lo más valiente que has visto hacer a alguien?", k: "¿Qué es lo más valiente que has visto?" },
    { q: "¿Cómo es un día normal para ti, desde que despiertas hasta la cena?", k: "¿Qué es lo primero que haces al despertar?" },
    { q: "¿Cuál fue la mejor comida de tu vida, y quién estaba ahí?", k: "¿Qué es lo más rico que has comido, y con quién estabas?" },
    { q: "¿Qué no te gustaba antes y ahora te encanta?", k: "¿Qué no te gustaba antes y ahora sí?" },
    { q: "¿Cuál es una regla en su mesa?", k: "¿Cuál es una regla en nuestra mesa? ¿Es buena?" },
    { q: "¿Cuándo fue la última vez que te reíste tanto que te dolió?", k: "¿Qué te ha hecho reír más?" },
    { q: "¿A qué hora se cena en su casa, quién se sienta dónde, y con qué comen?", k: "¿Dónde te sientas en la cena? ¿Quién se sienta a tu lado?" },
    { q: "¿Por qué discute su familia que en realidad da risa?", k: "¿Por qué cosa tonta discutimos?" },
    { q: "¿Qué tarea de la casa no quiere nadie, y a quién le acaba tocando?", k: "¿Qué tarea de la casa no te gusta? ¿Quién la hace?" },
    { q: "¿Qué puedes hacer ahora que hace un año no podías?", k: "¿Qué puedes hacer ahora que antes no podías?" },
    { q: "¿Cuál es tu rincón favorito de la casa, y qué haces ahí?", k: "¿Cuál es tu lugar favorito para sentarte?" },
    { q: "¿Qué se come en su casa cuando alguien se enferma?", k: "¿Qué comes cuando te enfermas?" },
    { q: "¿Qué historia de nuestra familia no debería olvidarse nunca?", k: "¿Qué historia de nuestra familia quieres volver a escuchar?" },
    { q: "¿Qué día del año espera más su familia, y qué hay en la mesa?", k: "¿Cuál es tu día especial favorito, y qué comemos?" },
    { q: "¿Qué es lo mejor de tener la edad que tienes?", k: "¿Qué es lo mejor de tener la edad que tienes?" },
    { q: "¿Qué es lo más hermoso que has visto al aire libre?", k: "¿Qué es lo más bonito que has visto afuera?" },
    { q: "¿Qué cosa pequeña hizo que hoy fuera un buen día?", k: "¿Qué fue lo mejor de hoy?" },
    { q: "¿Qué admiras de alguien que está en esta mesa?", k: "¿Qué tiene de bueno la persona que está a tu lado?" },
    { q: "¿Qué has hecho con tus propias manos que te da orgullo?", k: "¿Qué hiciste sin ayuda de nadie?" },
    { q: "¿Qué es lo primero que recuerdas?", k: "¿Qué es lo primero de todo que recuerdas?" },
    { q: "¿Qué pondrías en una caja para una familia que la abra dentro de cien años?", k: "¿Qué pondrías en una caja del tesoro para los niños del futuro?" },
    { q: "¿Qué cena rápida prepara su familia cuando todos están cansados?", k: "¿Qué comemos cuando todos estamos cansados?" },
    { q: "¿Qué tradición inventarías para nuestra familia?", k: "¿Qué cosa nueva debería hacer nuestra familia cada año?" },
    { q: "¿Cómo es el desayuno en su casa?", k: "¿Cuál es tu desayuno favorito?" },
    { q: "¿Qué hay afuera de tu ventana en este momento?", k: "¿Qué se ve desde nuestra ventana?" },
    { q: "¿Qué sonido oyes todos los días donde vives?", k: "¿Qué sonido oyes todos los días?" },
    { q: "¿Qué error te alegra haber cometido?", k: "¿Qué error te enseñó algo?" },
    { q: "¿De quién extrañas la comida?", k: "¿La comida de quién extrañas?" },
    { q: "¿Qué esperas con ilusión?", k: "¿Qué te emociona?" }
  ]
};
const QUESTIONS = QUESTION_TEXT.en;     // core.js counts on this name

// Keys only. The words for each are in strings.js. The server knows the same keys.
const WISHES = [{ key: "thanks" }, { key: "peace" }, { key: "rest" }, { key: "laughter" }, { key: "courage" }, { key: "bread" }, { key: "welcome" }, { key: "healing" }, { key: "hope" }];
const REACTIONS = ["exactly", "close", "night", "seconds"];
const GIFT_KINDS = ["recipe", "word", "custom", "drawing", "wish"];
const REPORT_REASONS = ["contact", "unkind", "adult", "pressure", "other"];
const MOODS = [];
// Languages a table can write in. The app's own screens are in English and Spanish so far.
const TABLE_LANGS = [["en", "English"], ["es", "Espa\u00F1ol"], ["ja", "\u65E5\u672C\u8A9E"], ["fr", "Fran\u00E7ais"], ["pt", "Portugu\u00EAs"], ["de", "Deutsch"], ["it", "Italiano"],
  ["ko", "\uD55C\uAD6D\uC5B4"], ["zh", "\u4E2D\u6587"], ["tl", "Tagalog"], ["ar", "\u0627\u0644\u0639\u0631\u0628\u064A\u0629"], ["hi", "\u0939\u093F\u0928\u094D\u0926\u0940"], ["sw", "Kiswahili"],
  ["vi", "Ti\u1EBFng Vi\u1EC7t"], ["id", "Bahasa Indonesia"], ["tr", "T\u00FCrk\u00E7e"], ["pl", "Polski"], ["uk", "\u0423\u043A\u0440\u0430\u0457\u043D\u0441\u044C\u043A\u0430"], ["ru", "\u0420\u0443\u0441\u0441\u043A\u0438\u0439"], ["nl", "Nederlands"]];
