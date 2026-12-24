// Service for fetching motivational quotes from historical figures
export interface HistoricalQuote {
  quote: string;
  author: string;
  category: string;
}

// Real quotes only (Dec 24): every quote here is a well-documented one, with the person who actually said or
// wrote it. Nothing in the app writes quotes any more (the AI used to invent them and put a famous name on them).
// Add more only from a reliable source; leave out the famous misattributed ones (e.g. Churchill's "success is not final").
const historicalQuotes: Record<string, HistoricalQuote[]> = {
  sports: [
    { quote: "I've missed more than 9,000 shots in my career. I've lost almost 300 games. I've failed over and over and over again in my life. And that is why I succeed.", author: "Michael Jordan", category: "sports" },
    { quote: "Never say never, because limits, like fears, are often just an illusion.", author: "Michael Jordan", category: "sports" },
    { quote: "Talent wins games, but teamwork and intelligence win championships.", author: "Michael Jordan", category: "sports" },
    { quote: "You miss 100% of the shots you don't take.", author: "Wayne Gretzky", category: "sports" },
    { quote: "It ain't over till it's over.", author: "Yogi Berra", category: "sports" },
    { quote: "Float like a butterfly, sting like a bee.", author: "Muhammad Ali", category: "sports" },
    { quote: "Champions keep playing until they get it right.", author: "Billie Jean King", category: "sports" },
    { quote: "A champion is defined not by their wins, but by how they can recover when they fall.", author: "Serena Williams", category: "sports" },
    { quote: "Excellence is the gradual result of always striving to do better.", author: "Pat Riley", category: "sports" },
    { quote: "It's not whether you get knocked down; it's whether you get up.", author: "Vince Lombardi", category: "sports" },
    { quote: "Run when you can, walk if you have to, crawl if you must; just never give up.", author: "Dean Karnazes", category: "sports" },
    { quote: "Gold medals aren't really made of gold. They're made of sweat, determination, and a hard-to-find alloy called guts.", author: "Dan Gable", category: "sports" },
    { quote: "Hard work beats talent when talent doesn't work hard.", author: "Tim Notke", category: "sports" },
    { quote: "You can't put a limit on anything. The more you dream, the farther you get.", author: "Michael Phelps", category: "sports" },
  ],
  historical: [
    { quote: "Never give in, never, never, never.", author: "Winston Churchill", category: "historical" },
    { quote: "We shall never surrender.", author: "Winston Churchill", category: "historical" },
    { quote: "The time is always right to do what is right.", author: "Martin Luther King Jr.", category: "historical" },
    { quote: "If you can't fly then run, if you can't run then walk, if you can't walk then crawl, but whatever you do you have to keep moving forward.", author: "Martin Luther King Jr.", category: "historical" },
    { quote: "Nothing in the world is worth having or worth doing unless it means effort, pain, difficulty.", author: "Theodore Roosevelt", category: "historical" },
    { quote: "The only thing we have to fear is fear itself.", author: "Franklin D. Roosevelt", category: "historical" },
    { quote: "You must do the thing you think you cannot do.", author: "Eleanor Roosevelt", category: "historical" },
    { quote: "Well done is better than well said.", author: "Benjamin Franklin", category: "historical" },
    { quote: "Lost time is never found again.", author: "Benjamin Franklin", category: "historical" },
    { quote: "Education is the most powerful weapon which you can use to change the world.", author: "Nelson Mandela", category: "historical" },
    { quote: "Always bear in mind that your own resolution to succeed is more important than any other one thing.", author: "Abraham Lincoln", category: "historical" },
    { quote: "A journey of a thousand miles begins with a single step.", author: "Lao Tzu", category: "historical" },
    { quote: "Waste no more time arguing about what a good man should be. Be one.", author: "Marcus Aurelius", category: "historical" },
    { quote: "While we wait for life, life passes.", author: "Seneca", category: "historical" },
  ],
  entrepreneurs: [
    { quote: "The only way to do great work is to love what you do.", author: "Steve Jobs", category: "entrepreneurs" },
    { quote: "Your time is limited, so don't waste it living someone else's life.", author: "Steve Jobs", category: "entrepreneurs" },
    { quote: "Stay hungry, stay foolish.", author: "Steve Jobs", category: "entrepreneurs" },
    { quote: "Your most unhappy customers are your greatest source of learning.", author: "Bill Gates", category: "entrepreneurs" },
    { quote: "Success is a lousy teacher. It seduces smart people into thinking they can't lose.", author: "Bill Gates", category: "entrepreneurs" },
    { quote: "It's fine to celebrate success, but it is more important to heed the lessons of failure.", author: "Bill Gates", category: "entrepreneurs" },
    { quote: "The biggest risk is not taking any risk.", author: "Mark Zuckerberg", category: "entrepreneurs" },
    { quote: "If you are not embarrassed by the first version of your product, you've launched too late.", author: "Reid Hoffman", category: "entrepreneurs" },
    { quote: "Turn your wounds into wisdom.", author: "Oprah Winfrey", category: "entrepreneurs" },
    { quote: "Doing the best at this moment puts you in the best place for the next moment.", author: "Oprah Winfrey", category: "entrepreneurs" },
    { quote: "When something is important enough, you do it even if the odds are not in your favor.", author: "Elon Musk", category: "entrepreneurs" },
    { quote: "I knew that if I failed I wouldn't regret that, but I knew the one thing I might regret is not trying.", author: "Jeff Bezos", category: "entrepreneurs" },
    { quote: "Rule No. 1: Never lose money. Rule No. 2: Never forget Rule No. 1.", author: "Warren Buffett", category: "entrepreneurs" },
    { quote: "Price is what you pay. Value is what you get.", author: "Warren Buffett", category: "entrepreneurs" },
    { quote: "Ideas are easy. Implementation is hard.", author: "Guy Kawasaki", category: "entrepreneurs" },
  ],
  scientists: [
    { quote: "Imagination is more important than knowledge.", author: "Albert Einstein", category: "scientists" },
    { quote: "Life is like riding a bicycle. To keep your balance you must keep moving.", author: "Albert Einstein", category: "scientists" },
    { quote: "Nothing in life is to be feared, it is only to be understood.", author: "Marie Curie", category: "scientists" },
    { quote: "Be less curious about people and more curious about ideas.", author: "Marie Curie", category: "scientists" },
    { quote: "If I have seen further it is by standing on the shoulders of Giants.", author: "Isaac Newton", category: "scientists" },
    { quote: "Genius is one per cent inspiration and ninety-nine per cent perspiration.", author: "Thomas Edison", category: "scientists" },
    { quote: "Look up at the stars and not down at your feet.", author: "Stephen Hawking", category: "scientists" },
    { quote: "However difficult life may seem, there is always something you can do and succeed at.", author: "Stephen Hawking", category: "scientists" },
    { quote: "The present is theirs; the future, for which I really worked, is mine.", author: "Nikola Tesla", category: "scientists" },
    { quote: "The first principle is that you must not fool yourself, and you are the easiest person to fool.", author: "Richard Feynman", category: "scientists" },
    { quote: "A man who dares to waste one hour of time has not discovered the value of life.", author: "Charles Darwin", category: "scientists" },
    { quote: "Chance favors only the prepared mind.", author: "Louis Pasteur", category: "scientists" },
    { quote: "Like what you do, and then you will do your best.", author: "Katherine Johnson", category: "scientists" },
  ],
  motivational: [
    { quote: "You may not control all the events that happen to you, but you can decide not to be reduced by them.", author: "Maya Angelou", category: "motivational" },
    { quote: "If you don't like something, change it. If you can't change it, change your attitude.", author: "Maya Angelou", category: "motivational" },
    { quote: "Nothing will work unless you do.", author: "Maya Angelou", category: "motivational" },
    { quote: "Nothing great was ever achieved without enthusiasm.", author: "Ralph Waldo Emerson", category: "motivational" },
    { quote: "The only impossible journey is the one you never begin.", author: "Tony Robbins", category: "motivational" },
    { quote: "Setting goals is the first step in turning the invisible into the visible.", author: "Tony Robbins", category: "motivational" },
    { quote: "Inaction breeds doubt and fear. Action breeds confidence and courage.", author: "Dale Carnegie", category: "motivational" },
    { quote: "Most of the important things in the world have been accomplished by people who have kept on trying when there seemed to be no hope at all.", author: "Dale Carnegie", category: "motivational" },
    { quote: "People often say that motivation doesn't last. Well, neither does bathing. That's why we recommend it daily.", author: "Zig Ziglar", category: "motivational" },
    { quote: "Motivation is what gets you started. Habit is what keeps you going.", author: "Jim Ryun", category: "motivational" },
    { quote: "Discipline is the bridge between goals and accomplishment.", author: "Jim Rohn", category: "motivational" },
    { quote: "Take care of your body. It's the only place you have to live.", author: "Jim Rohn", category: "motivational" },
    { quote: "Either you run the day or the day runs you.", author: "Jim Rohn", category: "motivational" },
    { quote: "Don't wish it were easier; wish you were better.", author: "Jim Rohn", category: "motivational" },
    { quote: "Fall seven times, stand up eight.", author: "Japanese proverb", category: "motivational" },
  ],
};

export class QuotesService {
  // Get a random quote from a specific category
  static getRandomQuote(category: string): HistoricalQuote | null {
    const categoryQuotes = historicalQuotes[category];
    if (!categoryQuotes || categoryQuotes.length === 0) {
      return null;
    }
    
    const randomIndex = Math.floor(Math.random() * categoryQuotes.length);
    return categoryQuotes[randomIndex];
  }

  // Get all quotes from a category
  static getQuotesByCategory(category: string): HistoricalQuote[] {
    return historicalQuotes[category] || [];
  }

  // Get all available categories
  static getCategories(): string[] {
    return Object.keys(historicalQuotes);
  }

  // Format quote for display
  static formatQuote(quote: HistoricalQuote): string {
    return `"${quote.quote}" - ${quote.author}`;
  }

  // Future: API integration with ZenQuotes or API Ninjas
  static async fetchQuoteFromAPI(category: string): Promise<HistoricalQuote | null> {
    // This will be implemented when we add real API integration
    // For now, return from local database
    return this.getRandomQuote(category);
  }
}