export interface AirportRecord {
  iata: string;
  name: string;
  city: string;
  country: string;
  countryCode: string;
  lat: number;
  lon: number;
  hub: boolean;
  aliases: string[];
}

export interface AirportMatch extends AirportRecord {
  matchScore: number;
  matchReason: "exact_iata" | "city_exact" | "alias_exact" | "prefix" | "fuzzy";
}

/**
 * Curated global dataset of 132 major commercial airports across Europe, Turkey,
 * Middle East, North America, Asia-Pacific, Latin America, and Africa.
 * Powers zero-API-key airport resolution and exact Haversine route distance math.
 */
export const GLOBAL_AIRPORTS: readonly AirportRecord[] = [
  // Turkey
  { iata: "IST", name: "Istanbul Airport", city: "Istanbul", country: "Turkey", countryCode: "TR", lat: 41.2753, lon: 28.7519, hub: true, aliases: ["istanbul", "istanbul european", "türkiye", "turkiye", "constantinople"] },
  { iata: "SAW", name: "Sabiha Gokcen International Airport", city: "Istanbul", country: "Turkey", countryCode: "TR", lat: 40.8986, lon: 29.3092, hub: true, aliases: ["sabiha", "sabiha gokcen", "istanbul asian", "pegasus hub"] },
  { iata: "ESB", name: "Ankara Esenboga Airport", city: "Ankara", country: "Turkey", countryCode: "TR", lat: 40.1281, lon: 32.9951, hub: true, aliases: ["ankara", "esenboga"] },
  { iata: "AYT", name: "Antalya Airport", city: "Antalya", country: "Turkey", countryCode: "TR", lat: 36.8987, lon: 30.8005, hub: true, aliases: ["antalya", "turkish riviera"] },
  { iata: "ADB", name: "Izmir Adnan Menderes Airport", city: "Izmir", country: "Turkey", countryCode: "TR", lat: 38.2924, lon: 27.1570, hub: false, aliases: ["izmir", "adnan menderes"] },
  { iata: "BJV", name: "Milas-Bodrum Airport", city: "Bodrum", country: "Turkey", countryCode: "TR", lat: 37.2506, lon: 27.6643, hub: false, aliases: ["bodrum", "milas"] },
  { iata: "DLM", name: "Dalaman Airport", city: "Dalaman", country: "Turkey", countryCode: "TR", lat: 36.7131, lon: 28.7925, hub: false, aliases: ["dalaman", "fethiye", "marmaris"] },
  { iata: "TZX", name: "Trabzon Airport", city: "Trabzon", country: "Turkey", countryCode: "TR", lat: 40.9951, lon: 39.7897, hub: false, aliases: ["trabzon", "black sea"] },

  // United Kingdom & Ireland
  { iata: "LHR", name: "London Heathrow Airport", city: "London", country: "United Kingdom", countryCode: "GB", lat: 51.4700, lon: -0.4543, hub: true, aliases: ["heathrow", "london", "lon", "uk"] },
  { iata: "LGW", name: "London Gatwick Airport", city: "London", country: "United Kingdom", countryCode: "GB", lat: 51.1537, lon: -0.1821, hub: true, aliases: ["gatwick", "london", "lon"] },
  { iata: "STN", name: "London Stansted Airport", city: "London", country: "United Kingdom", countryCode: "GB", lat: 51.8850, lon: 0.2350, hub: false, aliases: ["stansted", "london", "lon", "ryanair london"] },
  { iata: "LTN", name: "London Luton Airport", city: "London", country: "United Kingdom", countryCode: "GB", lat: 51.8747, lon: -0.3683, hub: false, aliases: ["luton", "london", "lon"] },
  { iata: "LCY", name: "London City Airport", city: "London", country: "United Kingdom", countryCode: "GB", lat: 51.5048, lon: 0.0495, hub: false, aliases: ["london city", "canary wharf"] },
  { iata: "MAN", name: "Manchester Airport", city: "Manchester", country: "United Kingdom", countryCode: "GB", lat: 53.3537, lon: -2.2750, hub: true, aliases: ["manchester"] },
  { iata: "EDI", name: "Edinburgh Airport", city: "Edinburgh", country: "United Kingdom", countryCode: "GB", lat: 55.9500, lon: -3.3725, hub: false, aliases: ["edinburgh", "scotland"] },
  { iata: "DUB", name: "Dublin Airport", city: "Dublin", country: "Ireland", countryCode: "IE", lat: 53.4213, lon: -6.2701, hub: true, aliases: ["dublin", "ireland"] },

  // Western & Central Europe
  { iata: "CDG", name: "Paris Charles de Gaulle Airport", city: "Paris", country: "France", countryCode: "FR", lat: 49.0097, lon: 2.5479, hub: true, aliases: ["paris", "par", "charles de gaulle", "roissy"] },
  { iata: "ORY", name: "Paris Orly Airport", city: "Paris", country: "France", countryCode: "FR", lat: 48.7262, lon: 2.3652, hub: false, aliases: ["orly", "paris", "par"] },
  { iata: "NCE", name: "Nice Cote d'Azur Airport", city: "Nice", country: "France", countryCode: "FR", lat: 43.6584, lon: 7.2159, hub: false, aliases: ["nice", "monaco", "french riviera"] },
  { iata: "LYS", name: "Lyon-Saint Exupery Airport", city: "Lyon", country: "France", countryCode: "FR", lat: 45.7256, lon: 5.0811, hub: false, aliases: ["lyon"] },
  { iata: "FRA", name: "Frankfurt Airport", city: "Frankfurt", country: "Germany", countryCode: "DE", lat: 50.0379, lon: 8.5622, hub: true, aliases: ["frankfurt", "lufthansa hub", "germany"] },
  { iata: "MUC", name: "Munich Airport", city: "Munich", country: "Germany", countryCode: "DE", lat: 48.3537, lon: 11.7750, hub: true, aliases: ["munich", "munchen", "muenchen"] },
  { iata: "BER", name: "Berlin Brandenburg Airport", city: "Berlin", country: "Germany", countryCode: "DE", lat: 52.3667, lon: 13.5033, hub: true, aliases: ["berlin", "brandenburg", "txl", "sxf"] },
  { iata: "DUS", name: "Dusseldorf Airport", city: "Dusseldorf", country: "Germany", countryCode: "DE", lat: 51.2895, lon: 6.7668, hub: false, aliases: ["dusseldorf", "duesseldorf"] },
  { iata: "HAM", name: "Hamburg Airport", city: "Hamburg", country: "Germany", countryCode: "DE", lat: 53.6304, lon: 9.9882, hub: false, aliases: ["hamburg"] },
  { iata: "AMS", name: "Amsterdam Airport Schiphol", city: "Amsterdam", country: "Netherlands", countryCode: "NL", lat: 52.3105, lon: 4.7683, hub: true, aliases: ["amsterdam", "schiphol", "holland", "netherlands"] },
  { iata: "BRU", name: "Brussels Airport", city: "Brussels", country: "Belgium", countryCode: "BE", lat: 50.9014, lon: 4.4844, hub: true, aliases: ["brussels", "zaventem", "belgium"] },
  { iata: "MAD", name: "Adolfo Suarez Madrid-Barajas Airport", city: "Madrid", country: "Spain", countryCode: "ES", lat: 40.4983, lon: -3.5676, hub: true, aliases: ["madrid", "barajas", "spain"] },
  { iata: "BCN", name: "Josep Tarradellas Barcelona-El Prat Airport", city: "Barcelona", country: "Spain", countryCode: "ES", lat: 41.2974, lon: 2.0833, hub: true, aliases: ["barcelona", "el prat", "catalonia"] },
  { iata: "PMI", name: "Palma de Mallorca Airport", city: "Palma de Mallorca", country: "Spain", countryCode: "ES", lat: 39.5517, lon: 2.7388, hub: false, aliases: ["mallorca", "palma"] },
  { iata: "AGP", name: "Malaga-Costa del Sol Airport", city: "Malaga", country: "Spain", countryCode: "ES", lat: 36.6749, lon: -4.4991, hub: false, aliases: ["malaga", "marbella"] },
  { iata: "LIS", name: "Humberto Delgado Airport", city: "Lisbon", country: "Portugal", countryCode: "PT", lat: 38.7742, lon: -9.1342, hub: true, aliases: ["lisbon", "lisboa", "portugal"] },
  { iata: "OPO", name: "Francisco Sa Carneiro Airport", city: "Porto", country: "Portugal", countryCode: "PT", lat: 41.2481, lon: -8.6814, hub: false, aliases: ["porto"] },
  { iata: "FCO", name: "Rome Fiumicino Airport", city: "Rome", country: "Italy", countryCode: "IT", lat: 41.8003, lon: 12.2389, hub: true, aliases: ["rome", "roma", "fiumicino", "leonardo da vinci", "italy"] },
  { iata: "MXP", name: "Milan Malpensa Airport", city: "Milan", country: "Italy", countryCode: "IT", lat: 45.6301, lon: 8.7255, hub: true, aliases: ["milan", "milano", "malpensa", "mil"] },
  { iata: "LIN", name: "Milan Linate Airport", city: "Milan", country: "Italy", countryCode: "IT", lat: 45.4451, lon: 9.2767, hub: false, aliases: ["linate", "milan", "mil"] },
  { iata: "VCE", name: "Venice Marco Polo Airport", city: "Venice", country: "Italy", countryCode: "IT", lat: 45.5053, lon: 12.3519, hub: false, aliases: ["venice", "venezia"] },
  { iata: "NAP", name: "Naples International Airport", city: "Naples", country: "Italy", countryCode: "IT", lat: 40.8860, lon: 14.2908, hub: false, aliases: ["naples", "napoli", "amalfi"] },
  { iata: "ZRH", name: "Zurich Airport", city: "Zurich", country: "Switzerland", countryCode: "CH", lat: 47.4647, lon: 8.5492, hub: true, aliases: ["zurich", "zuerich", "switzerland"] },
  { iata: "GVA", name: "Geneva Airport", city: "Geneva", country: "Switzerland", countryCode: "CH", lat: 46.2381, lon: 6.1089, hub: false, aliases: ["geneva", "geneve"] },
  { iata: "VIE", name: "Vienna International Airport", city: "Vienna", country: "Austria", countryCode: "AT", lat: 48.1103, lon: 16.5697, hub: true, aliases: ["vienna", "wien", "austria"] },

  // Northern, Eastern & Southern Europe
  { iata: "CPH", name: "Copenhagen Airport", city: "Copenhagen", country: "Denmark", countryCode: "DK", lat: 55.6180, lon: 12.6508, hub: true, aliases: ["copenhagen", "kobenhavn", "denmark"] },
  { iata: "ARN", name: "Stockholm Arlanda Airport", city: "Stockholm", country: "Sweden", countryCode: "SE", lat: 59.6519, lon: 17.9186, hub: true, aliases: ["stockholm", "arlanda", "sweden"] },
  { iata: "OSL", name: "Oslo Airport Gardermoen", city: "Oslo", country: "Norway", countryCode: "NO", lat: 60.1976, lon: 11.1004, hub: true, aliases: ["oslo", "gardermoen", "norway"] },
  { iata: "HEL", name: "Helsinki-Vantaa Airport", city: "Helsinki", country: "Finland", countryCode: "FI", lat: 60.3172, lon: 24.9633, hub: true, aliases: ["helsinki", "vantaa", "finland"] },
  { iata: "KEF", name: "Keflavik International Airport", city: "Reykjavik", country: "Iceland", countryCode: "IS", lat: 63.9850, lon: -22.6056, hub: false, aliases: ["reykjavik", "keflavik", "iceland"] },
  { iata: "ATH", name: "Athens International Airport", city: "Athens", country: "Greece", countryCode: "GR", lat: 37.9364, lon: 23.9445, hub: true, aliases: ["athens", "greece", "eleftherios venizelos"] },
  { iata: "PRG", name: "Vaclav Havel Airport Prague", city: "Prague", country: "Czechia", countryCode: "CZ", lat: 50.1008, lon: 14.2600, hub: true, aliases: ["prague", "praha", "czech", "czechia"] },
  { iata: "WAW", name: "Warsaw Chopin Airport", city: "Warsaw", country: "Poland", countryCode: "PL", lat: 52.1657, lon: 20.9671, hub: true, aliases: ["warsaw", "warszawa", "chopin", "poland"] },
  { iata: "KRK", name: "Krakow John Paul II International Airport", city: "Krakow", country: "Poland", countryCode: "PL", lat: 50.0777, lon: 19.7848, hub: false, aliases: ["krakow", "cracow"] },
  { iata: "BUD", name: "Budapest Ferenc Liszt International Airport", city: "Budapest", country: "Hungary", countryCode: "HU", lat: 47.4369, lon: 19.2556, hub: true, aliases: ["budapest", "hungary"] },
  { iata: "OTP", name: "Henri Coanda International Airport", city: "Bucharest", country: "Romania", countryCode: "RO", lat: 44.5711, lon: 26.0850, hub: true, aliases: ["bucharest", "otopeni", "romania"] },
  { iata: "SOF", name: "Sofia Airport", city: "Sofia", country: "Bulgaria", countryCode: "BG", lat: 42.6952, lon: 23.4062, hub: false, aliases: ["sofia", "bulgaria"] },
  { iata: "BEG", name: "Belgrade Nikola Tesla Airport", city: "Belgrade", country: "Serbia", countryCode: "RS", lat: 44.8184, lon: 20.3091, hub: false, aliases: ["belgrade", "serbia"] },
  { iata: "ZAG", name: "Zagreb Franjo Tudman Airport", city: "Zagreb", country: "Croatia", countryCode: "HR", lat: 45.7429, lon: 16.0688, hub: false, aliases: ["zagreb", "croatia"] },
  { iata: "LCA", name: "Larnaca International Airport", city: "Larnaca", country: "Cyprus", countryCode: "CY", lat: 34.8751, lon: 33.6249, hub: false, aliases: ["larnaca", "cyprus"] },
  { iata: "MLA", name: "Malta International Airport", city: "Valletta", country: "Malta", countryCode: "MT", lat: 35.8575, lon: 14.4775, hub: false, aliases: ["malta", "valletta"] },
  { iata: "TBS", name: "Tbilisi International Airport", city: "Tbilisi", country: "Georgia", countryCode: "GE", lat: 41.6692, lon: 44.9547, hub: false, aliases: ["tbilisi", "georgia"] },
  { iata: "GYD", name: "Heydar Aliyev International Airport", city: "Baku", country: "Azerbaijan", countryCode: "AZ", lat: 40.4675, lon: 50.0467, hub: false, aliases: ["baku", "azerbaijan"] },

  // Middle East & North Africa
  { iata: "DXB", name: "Dubai International Airport", city: "Dubai", country: "United Arab Emirates", countryCode: "AE", lat: 25.2532, lon: 55.3657, hub: true, aliases: ["dubai", "uae", "emirates hub"] },
  { iata: "AUH", name: "Zayed International Airport", city: "Abu Dhabi", country: "United Arab Emirates", countryCode: "AE", lat: 24.4330, lon: 54.6511, hub: true, aliases: ["abu dhabi", "etihad hub", "uae"] },
  { iata: "DOH", name: "Hamad International Airport", city: "Doha", country: "Qatar", countryCode: "QA", lat: 25.2731, lon: 51.6081, hub: true, aliases: ["doha", "qatar", "hamad"] },
  { iata: "RUH", name: "King Khalid International Airport", city: "Riyadh", country: "Saudi Arabia", countryCode: "SA", lat: 24.9576, lon: 46.6988, hub: true, aliases: ["riyadh", "saudi", "saudi arabia"] },
  { iata: "JED", name: "King Abdulaziz International Airport", city: "Jeddah", country: "Saudi Arabia", countryCode: "SA", lat: 21.6796, lon: 39.1565, hub: true, aliases: ["jeddah", "mecca", "saudi arabia"] },
  { iata: "TLV", name: "Ben Gurion Airport", city: "Tel Aviv", country: "Israel", countryCode: "IL", lat: 32.0114, lon: 34.8867, hub: true, aliases: ["tel aviv", "ben gurion", "israel"] },
  { iata: "AMM", name: "Queen Alia International Airport", city: "Amman", country: "Jordan", countryCode: "JO", lat: 31.7226, lon: 35.9932, hub: false, aliases: ["amman", "jordan"] },
  { iata: "MCT", name: "Muscat International Airport", city: "Muscat", country: "Oman", countryCode: "OM", lat: 23.5933, lon: 58.2844, hub: false, aliases: ["muscat", "oman"] },
  { iata: "BAH", name: "Bahrain International Airport", city: "Manama", country: "Bahrain", countryCode: "BH", lat: 26.2708, lon: 50.6336, hub: false, aliases: ["bahrain", "manama"] },
  { iata: "KWI", name: "Kuwait International Airport", city: "Kuwait City", country: "Kuwait", countryCode: "KW", lat: 29.2266, lon: 47.9689, hub: false, aliases: ["kuwait"] },
  { iata: "CAI", name: "Cairo International Airport", city: "Cairo", country: "Egypt", countryCode: "EG", lat: 30.1219, lon: 31.4056, hub: true, aliases: ["cairo", "egypt"] },
  { iata: "CMN", name: "Mohammed V International Airport", city: "Casablanca", country: "Morocco", countryCode: "MA", lat: 33.3675, lon: -7.5899, hub: true, aliases: ["casablanca", "morocco"] },
  { iata: "RAK", name: "Marrakesh Menara Airport", city: "Marrakesh", country: "Morocco", countryCode: "MA", lat: 31.6069, lon: -8.0363, hub: false, aliases: ["marrakesh", "marrakech"] },

  // North America (US & Canada)
  { iata: "JFK", name: "John F. Kennedy International Airport", city: "New York", country: "United States", countryCode: "US", lat: 40.6413, lon: -73.7781, hub: true, aliases: ["new york", "nyc", "kennedy", "manhattan"] },
  { iata: "EWR", name: "Newark Liberty International Airport", city: "New York", country: "United States", countryCode: "US", lat: 40.6895, lon: -74.1745, hub: true, aliases: ["newark", "new york", "nyc", "new jersey"] },
  { iata: "LGA", name: "LaGuardia Airport", city: "New York", country: "United States", countryCode: "US", lat: 40.7769, lon: -73.8740, hub: false, aliases: ["laguardia", "new york", "nyc"] },
  { iata: "LAX", name: "Los Angeles International Airport", city: "Los Angeles", country: "United States", countryCode: "US", lat: 33.9416, lon: -118.4085, hub: true, aliases: ["los angeles", "la", "california"] },
  { iata: "SFO", name: "San Francisco International Airport", city: "San Francisco", country: "United States", countryCode: "US", lat: 37.6213, lon: -122.3790, hub: true, aliases: ["san francisco", "sf", "bay area", "silicon valley"] },
  { iata: "ORD", name: "Chicago O'Hare International Airport", city: "Chicago", country: "United States", countryCode: "US", lat: 41.9742, lon: -87.9073, hub: true, aliases: ["chicago", "ohare", "o'hare", "chi"] },
  { iata: "ATL", name: "Hartsfield-Jackson Atlanta International Airport", city: "Atlanta", country: "United States", countryCode: "US", lat: 33.6407, lon: -84.4277, hub: true, aliases: ["atlanta", "delta hub"] },
  { iata: "DFW", name: "Dallas/Fort Worth International Airport", city: "Dallas", country: "United States", countryCode: "US", lat: 32.8998, lon: -97.0403, hub: true, aliases: ["dallas", "fort worth", "texas"] },
  { iata: "MIA", name: "Miami International Airport", city: "Miami", country: "United States", countryCode: "US", lat: 25.7959, lon: -80.2870, hub: true, aliases: ["miami", "florida"] },
  { iata: "BOS", name: "Boston Logan International Airport", city: "Boston", country: "United States", countryCode: "US", lat: 42.3656, lon: -71.0096, hub: true, aliases: ["boston", "logan"] },
  { iata: "SEA", name: "Seattle-Tacoma International Airport", city: "Seattle", country: "United States", countryCode: "US", lat: 47.4502, lon: -122.3088, hub: true, aliases: ["seattle", "tacoma", "seatac"] },
  { iata: "IAD", name: "Washington Dulles International Airport", city: "Washington", country: "United States", countryCode: "US", lat: 38.9531, lon: -77.4565, hub: true, aliases: ["washington", "washington dc", "dulles", "was"] },
  { iata: "DCA", name: "Ronald Reagan Washington National Airport", city: "Washington", country: "United States", countryCode: "US", lat: 38.8512, lon: -77.0402, hub: false, aliases: ["washington", "reagan", "dc", "was"] },
  { iata: "DEN", name: "Denver International Airport", city: "Denver", country: "United States", countryCode: "US", lat: 39.8561, lon: -104.6737, hub: true, aliases: ["denver", "colorado"] },
  { iata: "LAS", name: "Harry Reid International Airport", city: "Las Vegas", country: "United States", countryCode: "US", lat: 36.0840, lon: -115.1537, hub: true, aliases: ["las vegas", "vegas", "mccarran"] },
  { iata: "IAH", name: "George Bush Intercontinental Airport", city: "Houston", country: "United States", countryCode: "US", lat: 29.9902, lon: -95.3368, hub: true, aliases: ["houston", "texas"] },
  { iata: "MCO", name: "Orlando International Airport", city: "Orlando", country: "United States", countryCode: "US", lat: 28.4312, lon: -81.3081, hub: false, aliases: ["orlando", "disney"] },
  { iata: "PHX", name: "Phoenix Sky Harbor International Airport", city: "Phoenix", country: "United States", countryCode: "US", lat: 33.4373, lon: -112.0078, hub: true, aliases: ["phoenix", "arizona"] },
  { iata: "PHL", name: "Philadelphia International Airport", city: "Philadelphia", country: "United States", countryCode: "US", lat: 39.8744, lon: -75.2424, hub: true, aliases: ["philadelphia", "philly"] },
  { iata: "AUS", name: "Austin-Bergstrom International Airport", city: "Austin", country: "United States", countryCode: "US", lat: 30.1975, lon: -97.6664, hub: false, aliases: ["austin", "texas"] },
  { iata: "SAN", name: "San Diego International Airport", city: "San Diego", country: "United States", countryCode: "US", lat: 32.7338, lon: -117.1933, hub: false, aliases: ["san diego"] },
  { iata: "HNL", name: "Daniel K. Inouye International Airport", city: "Honolulu", country: "United States", countryCode: "US", lat: 21.3187, lon: -157.9225, hub: false, aliases: ["honolulu", "hawaii", "oahu"] },
  { iata: "YYZ", name: "Toronto Pearson International Airport", city: "Toronto", country: "Canada", countryCode: "CA", lat: 43.6777, lon: -79.6248, hub: true, aliases: ["toronto", "pearson", "canada"] },
  { iata: "YVR", name: "Vancouver International Airport", city: "Vancouver", country: "Canada", countryCode: "CA", lat: 49.1967, lon: -123.1815, hub: true, aliases: ["vancouver", "canada"] },
  { iata: "YUL", name: "Montreal-Pierre Elliott Trudeau International Airport", city: "Montreal", country: "Canada", countryCode: "CA", lat: 45.4706, lon: -73.7408, hub: true, aliases: ["montreal", "trudeau"] },
  { iata: "YYC", name: "Calgary International Airport", city: "Calgary", country: "Canada", countryCode: "CA", lat: 51.1215, lon: -114.0076, hub: false, aliases: ["calgary", "banff"] },

  // Asia-Pacific
  { iata: "SIN", name: "Singapore Changi Airport", city: "Singapore", country: "Singapore", countryCode: "SG", lat: 1.3644, lon: 103.9915, hub: true, aliases: ["singapore", "changi"] },
  { iata: "HND", name: "Tokyo Haneda Airport", city: "Tokyo", country: "Japan", countryCode: "JP", lat: 35.5494, lon: 139.7798, hub: true, aliases: ["tokyo", "haneda", "tyo", "japan"] },
  { iata: "NRT", name: "Narita International Airport", city: "Tokyo", country: "Japan", countryCode: "JP", lat: 35.7720, lon: 140.3929, hub: true, aliases: ["narita", "tokyo", "tyo", "japan"] },
  { iata: "KIX", name: "Kansai International Airport", city: "Osaka", country: "Japan", countryCode: "JP", lat: 34.4347, lon: 135.2441, hub: true, aliases: ["osaka", "kansai", "kyoto"] },
  { iata: "ICN", name: "Incheon International Airport", city: "Seoul", country: "South Korea", countryCode: "KR", lat: 37.4602, lon: 126.4407, hub: true, aliases: ["seoul", "incheon", "korea", "south korea"] },
  { iata: "GMP", name: "Gimpo International Airport", city: "Seoul", country: "South Korea", countryCode: "KR", lat: 37.5583, lon: 126.7906, hub: false, aliases: ["gimpo", "seoul"] },
  { iata: "BKK", name: "Suvarnabhumi Airport", city: "Bangkok", country: "Thailand", countryCode: "TH", lat: 13.6900, lon: 100.7501, hub: true, aliases: ["bangkok", "suvarnabhumi", "thailand"] },
  { iata: "HKT", name: "Phuket International Airport", city: "Phuket", country: "Thailand", countryCode: "TH", lat: 8.1132, lon: 98.3169, hub: false, aliases: ["phuket", "thailand"] },
  { iata: "HKG", name: "Hong Kong International Airport", city: "Hong Kong", country: "Hong Kong", countryCode: "HK", lat: 22.3080, lon: 113.9185, hub: true, aliases: ["hong kong", "chek lap kok"] },
  { iata: "TPE", name: "Taiwan Taoyuan International Airport", city: "Taipei", country: "Taiwan", countryCode: "TW", lat: 25.0797, lon: 121.2342, hub: true, aliases: ["taipei", "taoyuan", "taiwan"] },
  { iata: "KUL", name: "Kuala Lumpur International Airport", city: "Kuala Lumpur", country: "Malaysia", countryCode: "MY", lat: 2.7456, lon: 101.7072, hub: true, aliases: ["kuala lumpur", "klia", "malaysia"] },
  { iata: "CGK", name: "Soekarno-Hatta International Airport", city: "Jakarta", country: "Indonesia", countryCode: "ID", lat: -6.1256, lon: 106.6559, hub: true, aliases: ["jakarta", "indonesia"] },
  { iata: "DPS", name: "Ngurah Rai International Airport", city: "Bali", country: "Indonesia", countryCode: "ID", lat: -8.7482, lon: 115.1672, hub: true, aliases: ["bali", "denpasar", "ngurah rai"] },
  { iata: "MNL", name: "Ninoy Aquino International Airport", city: "Manila", country: "Philippines", countryCode: "PH", lat: 14.5086, lon: 121.0194, hub: true, aliases: ["manila", "philippines"] },
  { iata: "SGN", name: "Tan Son Nhat International Airport", city: "Ho Chi Minh City", country: "Vietnam", countryCode: "VN", lat: 10.8188, lon: 106.6519, hub: true, aliases: ["ho chi minh", "saigon", "vietnam"] },
  { iata: "HAN", name: "Noi Bai International Airport", city: "Hanoi", country: "Vietnam", countryCode: "VN", lat: 21.2212, lon: 105.8072, hub: false, aliases: ["hanoi", "vietnam"] },
  { iata: "PVG", name: "Shanghai Pudong International Airport", city: "Shanghai", country: "China", countryCode: "CN", lat: 31.1443, lon: 121.8083, hub: true, aliases: ["shanghai", "pudong", "china"] },
  { iata: "PEK", name: "Beijing Capital International Airport", city: "Beijing", country: "China", countryCode: "CN", lat: 40.0799, lon: 116.6031, hub: true, aliases: ["beijing", "peking", "china"] },
  { iata: "CAN", name: "Guangzhou Baiyun International Airport", city: "Guangzhou", country: "China", countryCode: "CN", lat: 23.3924, lon: 113.2988, hub: true, aliases: ["guangzhou", "canton"] },
  { iata: "DEL", name: "Indira Gandhi International Airport", city: "New Delhi", country: "India", countryCode: "IN", lat: 28.5562, lon: 77.1000, hub: true, aliases: ["delhi", "new delhi", "india"] },
  { iata: "BOM", name: "Chhatrapati Shivaji Maharaj International Airport", city: "Mumbai", country: "India", countryCode: "IN", lat: 19.0896, lon: 72.8656, hub: true, aliases: ["mumbai", "bombay", "india"] },
  { iata: "BLR", name: "Kempegowda International Airport", city: "Bengaluru", country: "India", countryCode: "IN", lat: 13.1986, lon: 77.7066, hub: true, aliases: ["bangalore", "bengaluru", "india"] },
  { iata: "SYD", name: "Sydney Kingsford Smith Airport", city: "Sydney", country: "Australia", countryCode: "AU", lat: -33.9399, lon: 151.1753, hub: true, aliases: ["sydney", "australia"] },
  { iata: "MEL", name: "Melbourne Airport", city: "Melbourne", country: "Australia", countryCode: "AU", lat: -37.6690, lon: 144.8410, hub: true, aliases: ["melbourne", "tullamarine", "australia"] },
  { iata: "BNE", name: "Brisbane Airport", city: "Brisbane", country: "Australia", countryCode: "AU", lat: -27.3842, lon: 153.1175, hub: false, aliases: ["brisbane", "gold coast"] },
  { iata: "AKL", name: "Auckland Airport", city: "Auckland", country: "New Zealand", countryCode: "NZ", lat: -37.0082, lon: 174.7850, hub: true, aliases: ["auckland", "new zealand"] },
  { iata: "MLE", name: "Velana International Airport", city: "Male", country: "Maldives", countryCode: "MV", lat: 4.1918, lon: 73.5291, hub: false, aliases: ["maldives", "male"] },

  // Latin America & Caribbean
  { iata: "MEX", name: "Mexico City International Airport", city: "Mexico City", country: "Mexico", countryCode: "MX", lat: 19.4361, lon: -99.0719, hub: true, aliases: ["mexico city", "cdmx", "mexico"] },
  { iata: "CUN", name: "Cancun International Airport", city: "Cancun", country: "Mexico", countryCode: "MX", lat: 21.0365, lon: -86.8771, hub: true, aliases: ["cancun", "riviera maya", "tulum"] },
  { iata: "GRU", name: "Sao Paulo/Guarulhos International Airport", city: "Sao Paulo", country: "Brazil", countryCode: "BR", lat: -23.4356, lon: -46.4731, hub: true, aliases: ["sao paulo", "guarulhos", "brazil"] },
  { iata: "GIG", name: "Rio de Janeiro/Galeao International Airport", city: "Rio de Janeiro", country: "Brazil", countryCode: "BR", lat: -22.8099, lon: -43.2506, hub: true, aliases: ["rio", "rio de janeiro", "galeao", "brazil"] },
  { iata: "BOG", name: "El Dorado International Airport", city: "Bogota", country: "Colombia", countryCode: "CO", lat: 4.7016, lon: -74.1469, hub: true, aliases: ["bogota", "colombia"] },
  { iata: "EZE", name: "Ministro Pistarini International Airport", city: "Buenos Aires", country: "Argentina", countryCode: "AR", lat: -34.8222, lon: -58.5358, hub: true, aliases: ["buenos aires", "ezeiza", "argentina"] },
  { iata: "SCL", name: "Arturo Merino Benitez International Airport", city: "Santiago", country: "Chile", countryCode: "CL", lat: -33.3930, lon: -70.7858, hub: true, aliases: ["santiago", "chile"] },
  { iata: "LIM", name: "Jorge Chavez International Airport", city: "Lima", country: "Peru", countryCode: "PE", lat: -12.0219, lon: -77.1143, hub: true, aliases: ["lima", "peru"] },
  { iata: "PTY", name: "Tocumen International Airport", city: "Panama City", country: "Panama", countryCode: "PA", lat: 9.0714, lon: -79.3835, hub: true, aliases: ["panama", "panama city", "tocumen"] },
  { iata: "PUJ", name: "Punta Cana International Airport", city: "Punta Cana", country: "Dominican Republic", countryCode: "DO", lat: 18.5674, lon: -68.3634, hub: false, aliases: ["punta cana", "dominican republic"] },

  // Sub-Saharan Africa
  { iata: "JNB", name: "O.R. Tambo International Airport", city: "Johannesburg", country: "South Africa", countryCode: "ZA", lat: -26.1367, lon: 28.2411, hub: true, aliases: ["johannesburg", "joburg", "south africa"] },
  { iata: "CPT", name: "Cape Town International Airport", city: "Cape Town", country: "South Africa", countryCode: "ZA", lat: -33.9715, lon: 18.6021, hub: true, aliases: ["cape town", "south africa"] },
  { iata: "ADD", name: "Addis Ababa Bole International Airport", city: "Addis Ababa", country: "Ethiopia", countryCode: "ET", lat: 8.9779, lon: 38.7993, hub: true, aliases: ["addis ababa", "ethiopia"] },
  { iata: "NBO", name: "Jomo Kenyatta International Airport", city: "Nairobi", country: "Kenya", countryCode: "KE", lat: -1.3192, lon: 36.9278, hub: true, aliases: ["nairobi", "kenya"] },
  { iata: "LOS", name: "Murtala Muhammed International Airport", city: "Lagos", country: "Nigeria", countryCode: "NG", lat: 6.5774, lon: 3.3212, hub: true, aliases: ["lagos", "nigeria"] },
];

const AIRPORT_BY_IATA = new Map<string, AirportRecord>(
  GLOBAL_AIRPORTS.map((airport) => [airport.iata, airport])
);

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function getAirportByIata(iata: string): AirportRecord | undefined {
  return AIRPORT_BY_IATA.get(iata.trim().toUpperCase());
}

export function resolveAirports(query: string, limit = 5): AirportMatch[] {
  const q = normalizeText(query);
  if (!q) return [];
  const cappedLimit = Math.max(1, Math.min(10, Math.floor(limit)));
  const qTokens = q.split(/\s+/).filter(Boolean);

  const scored: AirportMatch[] = [];

  for (const airport of GLOBAL_AIRPORTS) {
    const iataLower = airport.iata.toLowerCase();
    const cityLower = normalizeText(airport.city);
    const nameLower = normalizeText(airport.name);
    const countryLower = normalizeText(airport.country);
    const aliasesLower = airport.aliases.map(normalizeText);

    let score = 0;
    let reason: AirportMatch["matchReason"] = "fuzzy";

    if (iataLower === q) {
      score = 100;
      reason = "exact_iata";
    } else if (cityLower === q) {
      score = 92;
      reason = "city_exact";
    } else if (aliasesLower.includes(q)) {
      score = 88;
      reason = "alias_exact";
    } else if (
      iataLower.startsWith(q) ||
      cityLower.startsWith(q) ||
      nameLower.startsWith(q) ||
      aliasesLower.some((a) => a.startsWith(q))
    ) {
      score = 76;
      reason = "prefix";
    } else if (
      cityLower.includes(q) ||
      nameLower.includes(q) ||
      countryLower.includes(q) ||
      aliasesLower.some((a) => a.includes(q))
    ) {
      score = 62;
      reason = "fuzzy";
    } else if (qTokens.length > 1) {
      const haystack = `${iataLower} ${cityLower} ${nameLower} ${countryLower} ${aliasesLower.join(" ")}`;
      const matchedTokens = qTokens.filter((t) => haystack.includes(t));
      if (matchedTokens.length === qTokens.length) {
        score = 58;
        reason = "fuzzy";
      } else if (matchedTokens.length > 0) {
        score = Math.round((matchedTokens.length / qTokens.length) * 45);
        reason = "fuzzy";
      }
    }

    if (score > 0) {
      const hubBonus = airport.hub ? 4 : 0;
      scored.push({
        ...airport,
        matchScore: Math.min(100, score + hubBonus),
        matchReason: reason,
      });
    }
  }

  scored.sort((a, b) => {
    if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
    if (a.hub !== b.hub) return a.hub ? -1 : 1;
    return a.iata.localeCompare(b.iata);
  });

  return scored.slice(0, cappedLimit);
}

/**
 * Exact Haversine great-circle distance in kilometers between two airports.
 */
export function haversineDistanceKm(a: Pick<AirportRecord, "lat" | "lon">, b: Pick<AirportRecord, "lat" | "lon">): number {
  const R = 6371.0088;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLon = Math.sin(dLon / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLon * sinDLon;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
  return Number((R * c).toFixed(2));
}

export function kmToMiles(km: number): number {
  return Number((km * 0.621371).toFixed(2));
}
