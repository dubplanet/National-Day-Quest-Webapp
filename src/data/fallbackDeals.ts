export function getCategoryDeals(
  holidayName: string,
  categories: string[] = [],
  isFoodDeal = false,
  isRetailDeal = false
): any[] {
  const catsLower = categories.map(c => c.toLowerCase());
  let extraKeywords = "";
  for (const cat of categories) {
    const c = cat.toLowerCase();
    if (c === "food" || c === "beverages" || c === "drinks" || c === "dining") {
      extraKeywords += " burger fast food restaurant";
    } else if (c === "activity" || c === "fitness" || c === "sports") {
      extraKeywords += " fitness sport gym active running";
    } else if (c === "learning" || c === "education" || c === "science" || c === "technology") {
      extraKeywords += " tech science technology education learning book";
    } else if (c === "social" || c === "family" || c === "relationship") {
      extraKeywords += " family friend social love community";
    } else if (c === "creative" || c === "art" || c === "crafts") {
      extraKeywords += " art crafts creativity design";
    } else if (c === "shopping" || c === "retail") {
      extraKeywords += " shopping fashion retail store";
    } else if (c === "travel" || c === "adventure") {
      extraKeywords += " travel trip vacation adventure";
    }
  }

  if (isFoodDeal) {
    extraKeywords += " burger fast food restaurant";
  }
  if (isRetailDeal) {
    extraKeywords += " shopping fashion retail store";
  }

  const nameLower = (holidayName + " " + categories.join(" ") + extraKeywords).toLowerCase();

  // 1. Pizza & Italian Food
  if (
    nameLower.includes('pizza') ||
    nameLower.includes('pasta') ||
    nameLower.includes('spaghetti') ||
    nameLower.includes('lasagna') ||
    nameLower.includes('italian') ||
    nameLower.includes('sauce') ||
    nameLower.includes('domino') ||
    nameLower.includes('pizza hut') ||
    nameLower.includes('papa john')
  ) {
    return [
      {
        store: "Domino's Pizza",
        offer: "Carryout Special: Any 3-topping pizza or Dips & Twists combo",
        link: "https://www.dominos.com",
        code: "No code needed",
        expiration: "Ongoing"
      },
      {
        store: "Pizza Hut",
        offer: "Large 1-Topping Pizza online carryout special for $9.99",
        link: "https://www.pizzahut.com",
        code: "No code needed",
        expiration: "Ongoing"
      },
      {
        store: "Papa Johns",
        offer: "25% Off regular menu price pizzas online",
        link: "https://www.papajohns.com",
        code: "25OFF",
        expiration: "Tonight at 11:59 PM"
      },
      {
        store: "Little Caesars",
        offer: "Free 2-liter soda with any online pizza purchase",
        link: "https://littlecaesars.com",
        code: "FREE2L",
        expiration: "Today Only"
      },
      {
        store: "Marco's Pizza",
        offer: "30% Off all menu-price pizzas ordered online",
        link: "https://www.marcos.com",
        code: "GREAT30",
        expiration: "This Sunday"
      },
      {
        store: "California Pizza Kitchen",
        offer: "Buy one pizza, get one free for rewards members",
        link: "https://www.cpk.com",
        code: "BOGOPK",
        expiration: "Today Only"
      },
      {
        store: "Blaze Pizza",
        offer: "Free Drink and Cookie with any 11-inch build-your-own pizza",
        link: "https://www.blazepizza.com",
        code: "BLAZEFREE",
        expiration: "Limited time"
      },
      {
        store: "National Day Quest Pizza",
        offer: "Exclusive 25% Off Ceramic Pizza Stones & Peel celebration sets",
        link: "https://nationaldayquest.com",
        code: "PIZZAQUEST",
        expiration: "Today Only"
      }
    ];
  }

  // 2. Coffee, Tea & Cafe / Breakfast
  if (
    nameLower.includes('coffee') ||
    nameLower.includes('tea') ||
    nameLower.includes('espresso') ||
    nameLower.includes('latte') ||
    nameLower.includes('starbucks') ||
    nameLower.includes('dunkin') ||
    nameLower.includes('cafe') ||
    nameLower.includes('breakfast') ||
    nameLower.includes('waffle') ||
    nameLower.includes('pancake') ||
    nameLower.includes('brunch') ||
    nameLower.includes('morning')
  ) {
    return [
      {
        store: "Starbucks Rewards",
        offer: "Half-off any handcrafted beverage after 12 PM for members",
        link: "https://www.starbucks.com",
        code: "Claim in App",
        expiration: "Today Only"
      },
      {
        store: "Dunkin' Donuts",
        offer: "Free Medium Hot or Iced Coffee with any purchase",
        link: "https://www.dunkindonuts.com",
        code: "DUNKINCOFFEE",
        expiration: "Tonight at 11:59 PM"
      },
      {
        store: "Peet's Coffee",
        offer: "Buy 1 handcrafted beverage, get 1 free",
        link: "https://www.peets.com",
        code: "COFFEEBOGO",
        expiration: "Today Only"
      },
      {
        store: "Panera Bread",
        offer: "Free Unlimited Sip Club beverage trial for 3 months",
        link: "https://www.panerabread.com",
        code: "SIPFREE",
        expiration: "End of month"
      },
      {
        store: "Caribou Coffee",
        offer: "20% Off any packaged coffee beans or K-Cup pods",
        link: "https://www.cariboucoffee.com",
        code: "CARIBOU20",
        expiration: "This Saturday"
      },
      {
        store: "The Coffee Bean & Tea Leaf",
        offer: "Get a free pastry with the purchase of any large specialty beverage",
        link: "https://www.coffeebean.com",
        code: "SWEETCAFE",
        expiration: "Today Only"
      },
      {
        store: "Keurig Deals",
        offer: "Save 15% on all coffee makers and beverage pods",
        link: "https://www.keurig.com",
        code: "KEURIG15",
        expiration: "Limited time"
      },
      {
        store: "National Day Quest Coffee",
        offer: "25% Off our Organic 'Explorer Blend' Whole Bean Roast",
        link: "https://nationaldayquest.com",
        code: "COFFEEQUEST",
        expiration: "Today Only"
      }
    ];
  }

  // 3. Sweet Treats & Bakery (Desserts, Cake, Cookies, Donuts, Soufflé)
  if (
    nameLower.includes('cookie') ||
    nameLower.includes('donut') ||
    nameLower.includes('cake') ||
    nameLower.includes('chocolate') ||
    nameLower.includes('cupcake') ||
    nameLower.includes('soufflé') ||
    nameLower.includes('bakery') ||
    nameLower.includes('dessert') ||
    nameLower.includes('ice cream') ||
    nameLower.includes('yogurt') ||
    nameLower.includes('candy') ||
    nameLower.includes('sugar') ||
    nameLower.includes('sweet') ||
    nameLower.includes('pie') ||
    nameLower.includes('fudge') ||
    nameLower.includes('french')
  ) {
    return [
      {
        store: "Crumbl Cookies",
        offer: "Buy 3 Cookies, Get 1 Free on the Crumbl app",
        link: "https://crumblcookies.com",
        code: "Claim in App",
        expiration: "This Saturday"
      },
      {
        store: "Nothing Bundt Cakes",
        offer: "Free Bundtlet on your celebratory day when you join the eClub",
        link: "https://www.nothingbundtcakes.com",
        code: "No code needed",
        expiration: "Limited time"
      },
      {
        store: "Magnolia Bakery",
        offer: "15% Off world-famous banana pudding and gourmet cakes",
        link: "https://www.magnoliabakery.com",
        code: "SWEETTREAT",
        expiration: "Tonight at 11:59 PM"
      },
      {
        store: "Krispy Kreme",
        offer: "Buy any dozen donuts, get a dozen original glazed for $1",
        link: "https://www.krispykreme.com",
        code: "BOGODOZEN",
        expiration: "Today Only"
      },
      {
        store: "Dairy Queen",
        offer: "Buy one Blizzard Treat, get one free via DQ Rewards app",
        link: "https://www.dairyqueen.com",
        code: "BOGOBLIZZ",
        expiration: "Today Only"
      },
      {
        store: "Cinnabon",
        offer: "10% Off online orders of delicious fresh Minibons",
        link: "https://www.cinnabon.com",
        code: "BON10",
        expiration: "Ongoing"
      },
      {
        store: "Whole Foods Bakery",
        offer: "Save 15% on selected artisanal pastries, tarts, and cakes",
        link: "https://www.wholefoodsmarket.com",
        code: "No code needed",
        expiration: "This Saturday"
      },
      {
        store: "National Day Quest Bakery",
        offer: "25% Off Premium Baking Kits (includes soufflé and tart dishes)",
        link: "https://nationaldayquest.com",
        code: "BAKEQUEST",
        expiration: "Today Only"
      }
    ];
  }

  // 4. Burgers, Wings & Savory Grill (Fast Food, Grilling)
  if (
    nameLower.includes('burger') ||
    nameLower.includes('fries') ||
    nameLower.includes('grill') ||
    nameLower.includes('barbecue') ||
    nameLower.includes('bbq') ||
    nameLower.includes('steak') ||
    nameLower.includes('hot dog') ||
    nameLower.includes('sausage') ||
    nameLower.includes('chicken') ||
    nameLower.includes('wing') ||
    nameLower.includes('fast food')
  ) {
    return [
      {
        store: "Burger King",
        offer: "Free order of large French Fries with any online purchase of $1+",
        link: "https://www.bk.com",
        code: "Claim in App",
        expiration: "Ongoing"
      },
      {
        store: "Wendy's",
        offer: "Free Dave's Single burger with any purchase in the Wendy's app",
        link: "https://www.wendys.com",
        code: "Claim in App",
        expiration: "Today Only"
      },
      {
        store: "Buffalo Wild Wings",
        offer: "Buy one order of traditional wings, get one free (Tues/Thurs)",
        link: "https://www.buffalowildwings.com",
        code: "BOGOWINGS",
        expiration: "Limited time"
      },
      {
        store: "Sonic Drive-In",
        offer: "Half-price drinks and slushes all day when you order on the app",
        link: "https://www.sonicdrivein.com",
        code: "Claim in App",
        expiration: "Ongoing"
      },
      {
        store: "McDonald's",
        offer: "Free 10-piece Chicken McNuggets with $5+ purchase in app",
        link: "https://www.mcdonalds.com",
        code: "Claim in App",
        expiration: "This Sunday"
      },
      {
        store: "Shake Shack",
        offer: "Buy one ShackBurger, get one free between 2 PM and 5 PM online",
        link: "https://shakeshack.com",
        code: "SHACKBOGO",
        expiration: "Tonight at 5:00 PM"
      },
      {
        store: "Omaha Steaks",
        offer: "$30 Off all premium steak and grilling bundle purchases of $159+",
        link: "https://www.omahasteaks.com",
        code: "GRILL30",
        expiration: "Limited time"
      },
      {
        store: "National Day Quest Grill",
        offer: "25% Off our Deluxe BBQ Grilling Sets & Engraved Tools",
        link: "https://nationaldayquest.com",
        code: "GRILLQUEST",
        expiration: "Today Only"
      }
    ];
  }

  // 5. Mexican, Tacos & Spicy Food
  if (
    nameLower.includes('taco') ||
    nameLower.includes('burrito') ||
    nameLower.includes('nachos') ||
    nameLower.includes('mexican') ||
    nameLower.includes('salsa') ||
    nameLower.includes('spicy') ||
    nameLower.includes('chili')
  ) {
    return [
      {
        store: "Taco Bell",
        offer: "Free Crunchy Taco with any order of $5+ via Taco Bell App",
        link: "https://www.tacobell.com",
        code: "Claim in App",
        expiration: "Tonight at 11:59 PM"
      },
      {
        store: "Chipotle Mexican Grill",
        offer: "Free chips & fresh guacamole with purchase of any entree",
        link: "https://www.chipotle.com",
        code: "CHIPLOVE",
        expiration: "Today Only"
      },
      {
        store: "Qdoba Mexican Eats",
        offer: "Double Rewards Points on all handcrafted burrito bowls",
        link: "https://www.qdoba.com",
        code: "QDOBAPOINTS",
        expiration: "This Sunday"
      },
      {
        store: "Del Taco",
        offer: "Buy one get one free Del Taco or Grilled Chicken Taco",
        link: "https://www.deltaco.com",
        code: "TACOBOGO",
        expiration: "Today Only"
      },
      {
        store: "Moe's Southwest Grill",
        offer: "$5 Off any celebratory meal purchase of $15+ online",
        link: "https://www.moes.com",
        code: "MOES5OFF",
        expiration: "This Saturday"
      },
      {
        store: "Margaritaville Restaurants",
        offer: "Free appetizer with the purchase of two signature entrees",
        link: "https://www.margaritaville.com",
        code: "CELEBRATE",
        expiration: "Limited time"
      },
      {
        store: "Whole Foods",
        offer: "Save 15% on selected fresh organic chips, salsas, and tortillas",
        link: "https://www.wholefoodsmarket.com",
        code: "No code needed",
        expiration: "This Saturday"
      },
      {
        store: "National Day Quest Tacos",
        offer: "25% Off our Ceramic Taco Stand Holders & Salsa bowls",
        link: "https://nationaldayquest.com",
        code: "TACOQUEST",
        expiration: "Today Only"
      }
    ];
  }

  // 6. Drinks, Beverages & Spirits
  if (
    nameLower.includes('beer') ||
    nameLower.includes('wine') ||
    nameLower.includes('whiskey') ||
    nameLower.includes('cocktail') ||
    nameLower.includes('tequila') ||
    nameLower.includes('drink') ||
    nameLower.includes('juice') ||
    nameLower.includes('soda') ||
    nameLower.includes('beverage') ||
    nameLower.includes('bar')
  ) {
    return [
      {
        store: "Total Wine & More",
        offer: "$10 Off any mix-and-match purchase of 12 or more wines",
        link: "https://www.totalwine.com",
        code: "WINE10",
        expiration: "This Saturday"
      },
      {
        store: "Wine.com",
        offer: "$20 Off your first celebratory order of $100+",
        link: "https://www.wine.com",
        code: "NEW20",
        expiration: "Ongoing"
      },
      {
        store: "Drizly / Uber Eats Alcohol",
        offer: "Free Delivery on your first local beverage delivery of $15+",
        link: "https://www.ubereats.com",
        code: "DELIVFREE",
        expiration: "Limited time"
      },
      {
        store: "Saucey",
        offer: "$10 Off your first express delivery order on the app",
        link: "https://www.saucey.com",
        code: "SAUCEY10",
        expiration: "Limited time"
      },
      {
        store: "Starbucks Refreshers",
        offer: "Buy 1 iced refresher or tea, get 1 free after 2 PM",
        link: "https://www.starbucks.com",
        code: "Claim in App",
        expiration: "Today Only"
      },
      {
        store: "Liquid Death",
        offer: "10% Off all mountain waters and celebratory beverage cases",
        link: "https://liquiddeath.com",
        code: "DEATH10",
        expiration: "Ongoing"
      },
      {
        store: "Keurig Drinks",
        offer: "15% Off all specialty iced tea and lemonade drink pods",
        link: "https://www.keurig.com",
        code: "ICED15",
        expiration: "This Sunday"
      },
      {
        store: "National Day Quest Drinks",
        offer: "25% Off our Deluxe Insulated Tumbler & Celebration Drinkware",
        link: "https://nationaldayquest.com",
        code: "DRINKQUEST",
        expiration: "Today Only"
      }
    ];
  }

  // 7. Art, Crafts, Creativity & Design
  if (
    nameLower.includes('creativity') ||
    nameLower.includes('art') ||
    nameLower.includes('paint') ||
    nameLower.includes('drawing') ||
    nameLower.includes('craft') ||
    nameLower.includes('sew') ||
    nameLower.includes('knit') ||
    nameLower.includes('photo') ||
    nameLower.includes('photography') ||
    nameLower.includes('gallery') ||
    nameLower.includes('design')
  ) {
    return [
      {
        store: "Michaels",
        offer: "30% Off all regular priced craft & art supplies online",
        link: "https://www.michaels.com",
        code: "30CREATE",
        expiration: "Tonight at 11:59 PM"
      },
      {
        store: "JOANN Fabrics",
        offer: "25% Off your entire purchase online or in-store",
        link: "https://www.joann.com",
        code: "CREATE25",
        expiration: "Today Only"
      },
      {
        store: "Hobby Lobby",
        offer: "40% Off any single regular priced item in-store",
        link: "https://www.hobbylobby.com",
        code: "No code needed",
        expiration: "Saturday Night"
      },
      {
        store: "Adobe Creative Cloud",
        offer: "Save over 60% on the Creative Cloud All Apps plan",
        link: "https://www.adobe.com",
        code: "No code needed",
        expiration: "Ongoing"
      },
      {
        store: "Skillshare",
        offer: "Get 1 Month Free of unlimited creative and art class access",
        link: "https://www.skillshare.com",
        code: "No code needed",
        expiration: "Limited time"
      },
      {
        store: "Canva Pro",
        offer: "Free 30-day trial of Canva Pro design suite and templates",
        link: "https://www.canva.com",
        code: "No code needed",
        expiration: "Ongoing"
      },
      {
        store: "Blick Art Materials",
        offer: "20% Off orders of $99+ with free shipping on art supplies",
        link: "https://www.dickblick.com",
        code: "BLICK20",
        expiration: "This Sunday"
      },
      {
        store: "National Day Quest Crafts",
        offer: "25% Off Premium Canvas Paint & Craft Quest Celebration Kits",
        link: "https://nationaldayquest.com",
        code: "CRAFTQUEST",
        expiration: "Today Only"
      }
    ];
  }

  // 8. Tech, Science, Software, Gaming & Education
  if (
    nameLower.includes('tech') ||
    nameLower.includes('technology') ||
    nameLower.includes('computer') ||
    nameLower.includes('software') ||
    nameLower.includes('phone') ||
    nameLower.includes('electronic') ||
    nameLower.includes('game') ||
    nameLower.includes('gaming') ||
    nameLower.includes('xbox') ||
    nameLower.includes('playstation') ||
    nameLower.includes('nintendo') ||
    nameLower.includes('cyber') ||
    nameLower.includes('code') ||
    nameLower.includes('coding') ||
    nameLower.includes('science') ||
    nameLower.includes('space') ||
    nameLower.includes('robot') ||
    nameLower.includes('academy') ||
    nameLower.includes('learn') ||
    nameLower.includes('book') ||
    nameLower.includes('read') ||
    nameLower.includes('library') ||
    nameLower.includes('education')
  ) {
    return [
      {
        store: "Best Buy",
        offer: "Save up to $150 on selected tech items, hardware, and electronics",
        link: "https://www.bestbuy.com",
        code: "No code needed",
        expiration: "This Saturday"
      },
      {
        store: "Apple Store",
        offer: "Special student & creator pricing on selected iPad and Mac models",
        link: "https://www.apple.com",
        code: "No code needed",
        expiration: "Ongoing"
      },
      {
        store: "Newegg",
        offer: "10% Off PC hardware and electronics accessories",
        link: "https://www.newegg.com",
        code: "TECH10",
        expiration: "Today Only"
      },
      {
        store: "Udemy",
        offer: "Get up to 85% Off popular science, tech, and coding courses",
        link: "https://www.udemy.com",
        code: "LEARNTECH",
        expiration: "Tonight at 11:59 PM"
      },
      {
        store: "Microsoft Store",
        offer: "Save 10% on selected Xbox controllers and gaming gear",
        link: "https://www.microsoft.com",
        code: "GAME10",
        expiration: "Limited time"
      },
      {
        store: "Coursera",
        offer: "Get a free 7-day trial of professional tech & science certificate courses",
        link: "https://www.coursera.org",
        code: "No code needed",
        expiration: "Ongoing"
      },
      {
        store: "HP Store",
        offer: "Extra 5% Off selected home office printers and tech accessories",
        link: "https://www.hp.com",
        code: "HPTECH5",
        expiration: "This Sunday"
      },
      {
        store: "National Day Quest Academy",
        offer: "3 Months Free Premium access to coding & interactive science quests",
        link: "https://nationaldayquest.com",
        code: "CODEQUEST",
        expiration: "Today Only"
      }
    ];
  }

  // 9. Outdoors, Nature, Pets & Environment (Endangered Species, Gardening)
  if (
    nameLower.includes('gardening') ||
    nameLower.includes('garden') ||
    nameLower.includes('plant') ||
    nameLower.includes('flower') ||
    nameLower.includes('endangered') ||
    nameLower.includes('animal') ||
    nameLower.includes('dog') ||
    nameLower.includes('cat') ||
    nameLower.includes('pet') ||
    nameLower.includes('wildlife') ||
    nameLower.includes('park') ||
    nameLower.includes('hiking') ||
    nameLower.includes('camping') ||
    nameLower.includes('fish') ||
    nameLower.includes('hunt') ||
    nameLower.includes('nature') ||
    nameLower.includes('forest') ||
    nameLower.includes('eco') ||
    nameLower.includes('species') ||
    nameLower.includes('earth')
  ) {
    return [
      {
        store: "REI Co-op",
        offer: "20% Off one full-price outdoor or hiking gear item",
        link: "https://www.rei.com",
        code: "OUTDOOR20",
        expiration: "This Saturday"
      },
      {
        store: "Patagonia",
        offer: "Free Shipping on eco-friendly adventure wear and outdoor gear",
        link: "https://www.patagonia.com",
        code: "No code needed",
        expiration: "Ongoing"
      },
      {
        store: "Dick's Sporting Goods",
        offer: "$10 Off outdoor recreation and camping equipment of $50+",
        link: "https://www.dickssportinggoods.com",
        code: "SPORTS10",
        expiration: "This Sunday"
      },
      {
        store: "WWF Gift Shop",
        offer: "Free shipping on eco-friendly gifts and species adoptions",
        link: "https://worldwildlife.org",
        code: "WWFSAVE",
        expiration: "Tonight at 11:59 PM"
      },
      {
        store: "The Home Depot",
        offer: "10% Off all plants, seeds, fertilizers, and garden supplies",
        link: "https://www.homedepot.com",
        code: "GARDEN10",
        expiration: "This Sunday"
      },
      {
        store: "Petco",
        offer: "15% Off your first online order of pet food, treats, and supplies",
        link: "https://www.petco.com",
        code: "PETLOVE",
        expiration: "Limited time"
      },
      {
        store: "National Parks Conservation Shop",
        offer: "10% Off National Parks commemorative celebration items",
        link: "https://www.npca.org",
        code: "PARKLOVE",
        expiration: "Ongoing"
      },
      {
        store: "National Day Quest Adventures",
        offer: "25% Off Premium Outdoor Explorer & Garden Planting sets",
        link: "https://nationaldayquest.com",
        code: "ECOQUEST",
        expiration: "Today Only"
      }
    ];
  }

  // 10. Sports, Fitness, Gym & Wellness
  if (
    nameLower.includes('sport') ||
    nameLower.includes('fitness') ||
    nameLower.includes('gym') ||
    nameLower.includes('run') ||
    nameLower.includes('golf') ||
    nameLower.includes('soccer') ||
    nameLower.includes('football') ||
    nameLower.includes('basketball') ||
    nameLower.includes('baseball') ||
    nameLower.includes('athletic') ||
    nameLower.includes('wellness') ||
    nameLower.includes('yoga')
  ) {
    return [
      {
        store: "Nike Store",
        offer: "Extra 20% Off selected celebratory athletic apparel and shoes",
        link: "https://www.nike.com",
        code: "NIKE20",
        expiration: "This Sunday"
      },
      {
        store: "Under Armour",
        offer: "Free Shipping on activewear and fitness gear orders of $60+",
        link: "https://www.underarmour.com",
        code: "No code needed",
        expiration: "Ongoing"
      },
      {
        store: "Dick's Sporting Goods",
        offer: "Save up to 40% on sports balls, tennis rackets, and training gear",
        link: "https://www.dickssportinggoods.com",
        code: "No code needed",
        expiration: "This Saturday"
      },
      {
        store: "Planet Fitness",
        offer: "Join for just $1 startup fee and get access to modern fitness tools",
        link: "https://www.planetfitness.com",
        code: "No code needed",
        expiration: "Limited time"
      },
      {
        store: "Fitbit Deals",
        offer: "$30 Off selected fitness trackers and celebratory watches",
        link: "https://www.fitbit.com",
        code: "FITBIT30",
        expiration: "This Saturday"
      },
      {
        store: "Adidas Store",
        offer: "15% Off all fitness sneakers and training wear",
        link: "https://www.adidas.com",
        code: "ACTIVE15",
        expiration: "Today Only"
      },
      {
        store: "Gatorade Store",
        offer: "10% Off all electrolyte sports drinks, powders, and squeeze bottles",
        link: "https://www.gatorade.com",
        code: "ENERGY10",
        expiration: "Ongoing"
      },
      {
        store: "National Day Quest active",
        offer: "25% Off our High-Performance Quest Water Bottles & Active packs",
        link: "https://nationaldayquest.com",
        code: "QUESTACTIVE",
        expiration: "Today Only"
      }
    ];
  }

  // 11. Family, Social, Friends & Love (Mother's Day, Relative, Community)
  if (
    nameLower.includes('mother') ||
    nameLower.includes('father') ||
    nameLower.includes('parent') ||
    nameLower.includes('relative') ||
    nameLower.includes('sibling') ||
    nameLower.includes('friend') ||
    nameLower.includes('relationship') ||
    nameLower.includes('party') ||
    nameLower.includes('family') ||
    nameLower.includes('reunion') ||
    nameLower.includes('community') ||
    nameLower.includes('social') ||
    nameLower.includes('love')
  ) {
    return [
      {
        store: "Etsy",
        offer: "15% Off selected unique, custom handcrafted gifts for relatives & family",
        link: "https://www.etsy.com",
        code: "FAMILY15",
        expiration: "This Sunday"
      },
      {
        store: "1-800-Flowers",
        offer: "20% Off celebratory floral arrangements and beautiful bouquets",
        link: "https://www.1800flowers.com",
        code: "LOVEFLOWERS",
        expiration: "Today Only"
      },
      {
        store: "Shutterfly",
        offer: "Free Custom Photo Book or 40% off custom family gifts",
        link: "https://www.shutterfly.com",
        code: "MEMORIES",
        expiration: "Tonight at 11:59 PM"
      },
      {
        store: "GiftTree",
        offer: "15% Off gourmet gift baskets, chocolates, and celebration crates",
        link: "https://www.gifttree.com",
        code: "CELEBRATE15",
        expiration: "This Saturday"
      },
      {
        store: "Harry & David",
        offer: "15% Off all premium fresh fruit baskets and celebration assortments",
        link: "https://www.harryanddavid.com",
        code: "GIFT15",
        expiration: "Limited time"
      },
      {
        store: "Hallmark Gold Crown",
        offer: "$5 Off any greeting card and celebration gift purchase of $10+",
        link: "https://www.hallmark.com",
        code: "HALLMARK5",
        expiration: "Ongoing"
      },
      {
        store: "Minted",
        offer: "15% Off custom celebratory greeting cards, announcements, and gifts",
        link: "https://www.minted.com",
        code: "FAMILY15",
        expiration: "This Sunday"
      },
      {
        store: "National Day Quest Social",
        offer: "25% Off custom engraved celebration photo frames & Quest albums",
        link: "https://nationaldayquest.com",
        code: "SOCIALQUEST",
        expiration: "Today Only"
      }
    ];
  }

  // 12. Fashion, Beauty & Retail Shopping
  if (
    nameLower.includes('shopping') ||
    nameLower.includes('deal') ||
    nameLower.includes('fashion') ||
    nameLower.includes('clothing') ||
    nameLower.includes('shoe') ||
    nameLower.includes('apparel') ||
    nameLower.includes('beauty') ||
    nameLower.includes('makeup') ||
    nameLower.includes('cosmetics') ||
    nameLower.includes('jewelry') ||
    nameLower.includes('retail') ||
    nameLower.includes('store')
  ) {
    return [
      {
        store: "Sephora",
        offer: "Free beauty sample bag with any online purchase of $25+ for members",
        link: "https://www.sephora.com",
        code: "BEAUTYBAG",
        expiration: "Today Only"
      },
      {
        store: "Nordstrom",
        offer: "Save up to 40% in the Nordstrom Anniversary/Seasonal Sale",
        link: "https://www.nordstrom.com",
        code: "No code needed",
        expiration: "This Sunday"
      },
      {
        store: "Ulta Beauty",
        offer: "20% Off any single qualifying item online or in-store",
        link: "https://www.ulta.com",
        code: "ULTABEAUTY20",
        expiration: "Tonight at 11:59 PM"
      },
      {
        store: "Target Circle",
        offer: "15% Off selected clothing and activewear in the Target app",
        link: "https://www.target.com",
        code: "Claim in App",
        expiration: "This Saturday"
      },
      {
        store: "ASOS",
        offer: "Extra 15% Off fashion apparel and accessories for new customers",
        link: "https://www.asos.com",
        code: "NEWASOS",
        expiration: "Ongoing"
      },
      {
        store: "Macy's",
        offer: "Extra 20% Off designer brand clothes, accessories, and shoes",
        link: "https://www.macys.com",
        code: "MACYS20",
        expiration: "Limited time"
      },
      {
        store: "Zappos",
        offer: "10% Off top brand athletic shoes and active boots online",
        link: "https://www.zappos.com",
        code: "ZAPPOS10",
        expiration: "This Saturday"
      },
      {
        store: "National Day Quest Gear",
        offer: "25% Off all official National Day Quest premium hoodies & t-shirts",
        link: "https://nationaldayquest.com",
        code: "QUESTGEAR",
        expiration: "Today Only"
      }
    ];
  }

  // 13. Travel, Vacation & Adventure
  if (
    nameLower.includes('travel') ||
    nameLower.includes('flight') ||
    nameLower.includes('airline') ||
    nameLower.includes('hotel') ||
    nameLower.includes('cruise') ||
    nameLower.includes('trip') ||
    nameLower.includes('vacation') ||
    nameLower.includes('map') ||
    nameLower.includes('adventure')
  ) {
    return [
      {
        store: "Expedia",
        offer: "Save 10% or more on selected celebratory hotel stays for members",
        link: "https://www.expedia.com",
        code: "Claim in App",
        expiration: "Ongoing"
      },
      {
        store: "Booking.com",
        offer: "Up to 15% Off local getaway deals and resort celebrations",
        link: "https://www.booking.com",
        code: "No code needed",
        expiration: "This Sunday"
      },
      {
        store: "Airbnb",
        offer: "Explore unique local guest cabins and adventure retreats",
        link: "https://www.airbnb.com",
        code: "No code needed",
        expiration: "Ongoing"
      },
      {
        store: "Southwest Airlines",
        offer: "Save up to $100 on mix-and-match flight & hotel travel packages",
        link: "https://www.southwest.com",
        code: "TRAVEL100",
        expiration: "Tonight at 11:59 PM"
      },
      {
        store: "Uber",
        offer: "$10 Off your next reservation ride to a celebration",
        link: "https://www.uber.com",
        code: "RIDEQUEST",
        expiration: "Limited time"
      },
      {
        store: "Hertz Rent-A-Car",
        offer: "Save 15% on weekend luxury car rentals online",
        link: "https://www.hertz.com",
        code: "HERTZ15",
        expiration: "This Sunday"
      },
      {
        store: "TripAdvisor",
        offer: "10% Off tickets and passes to top outdoor local activities",
        link: "https://www.tripadvisor.com",
        code: "ADVENTURE10",
        expiration: "Ongoing"
      },
      {
        store: "National Day Quest Travel",
        offer: "25% Off our Eco-Leather Quest Passport & Luggage Tag sets",
        link: "https://nationaldayquest.com",
        code: "TRAVELQUEST",
        expiration: "Today Only"
      }
    ];
  }

  // 14. DEFAULT / General Celebration (Rich fallback)
  const isFoodRelated = isFoodDeal || catsLower.includes('food') || catsLower.includes('dining') || catsLower.includes('restaurant') || catsLower.includes('restaurants');

  if (isFoodRelated) {
    return [
      {
        store: "Uber Eats",
        offer: "$15 Off your first local gourmet dinner order of $20+",
        link: "https://www.ubereats.com",
        code: "US15EATS",
        expiration: "End of year"
      },
      {
        store: "DoorDash",
        offer: "$10 Off your celebratory food or snack delivery order of $15+",
        link: "https://www.doordash.com",
        code: "FESTIVAL10",
        expiration: "Tonight at 11:59 PM"
      },
      {
        store: "Grubhub",
        offer: "Free food delivery on orders over $15 for Grubhub+ members",
        link: "https://www.grubhub.com",
        code: "DELISHFREE",
        expiration: "Today Only"
      },
      {
        store: "Target",
        offer: "Save 10% on celebration supplies, snacks, and decorations",
        link: "https://www.target.com",
        code: "Claim in App",
        expiration: "This Saturday"
      },
      {
        store: "Amazon Deals",
        offer: "Save up to 40% on daily celebration gifts and quest supplies",
        link: "https://www.amazon.com",
        code: "No code needed",
        expiration: "Ongoing"
      },
      {
        store: "Etsy",
        offer: "10% Off selected handcrafted decorations and celebration sets",
        link: "https://www.etsy.com",
        code: "QUEST10",
        expiration: "Limited time"
      },
      {
        store: "Gourmet Gift Baskets",
        offer: "15% Off all premium holiday and celebration gift baskets",
        link: "https://www.gourmetgiftbaskets.com",
        code: "CELEBRATE15",
        expiration: "48 Hours"
      },
      {
        store: "National Day Quest",
        offer: "25% Off Deluxe Quest Kits (includes badges, stickers, and maps)",
        link: "https://nationaldayquest.com",
        code: "QUEST25",
        expiration: "Today Only"
      }
    ];
  }

  // Non-food default / General celebration (No food delivery apps)
  return [
    {
      store: "Target",
      offer: "Save 10% on celebration supplies, decorations, and party essentials",
      link: "https://www.target.com",
      code: "Claim in App",
      expiration: "This Saturday"
    },
    {
      store: "Amazon Deals",
      offer: "Save up to 40% on daily celebration gifts, stationery, and quest gear",
      link: "https://www.amazon.com",
      code: "No code needed",
      expiration: "Ongoing"
    },
    {
      store: "Etsy",
      offer: "10% Off selected handcrafted custom gifts, decorations, and celebration sets",
      link: "https://www.etsy.com",
      code: "QUEST10",
      expiration: "Limited time"
    },
    {
      store: "National Day Quest",
      offer: "25% Off Deluxe Quest Kits (includes badges, stickers, and maps)",
      link: "https://nationaldayquest.com",
      code: "QUEST25",
      expiration: "Today Only"
    },
    {
      store: "Best Buy",
      offer: "Special discounts on daily electronics and tech celebration gear",
      link: "https://www.bestbuy.com",
      code: "No code needed",
      expiration: "This Saturday"
    },
    {
      store: "Macy's",
      offer: "Save 15% on style, accessories, and home goods for your celebration",
      link: "https://www.macys.com",
      code: "MACY15",
      expiration: "Limited time"
    },
    {
      store: "Walmart",
      offer: "Save on home goods, outdoor gear, and everyday celebration essentials",
      link: "https://www.walmart.com",
      code: "No code needed",
      expiration: "Ongoing"
    },
    {
      store: "CVS Pharmacy",
      offer: "Save 20% on photo prints and custom celebration card orders",
      link: "https://www.cvs.com",
      code: "20PRINT",
      expiration: "This Saturday"
    }
  ];
}
