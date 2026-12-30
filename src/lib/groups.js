// The groups that ship with the extension.
//
// `sites`  address patterns (same syntax as the ones you add yourself).
// `hints`  clues used to guess a category for sites that are on no list:
//   label  a whole word in the hostname       (shop.example.com, my-shop.example)
//   host   text anywhere in the site's name   (cannonshop.example)
//   tld    the end of the hostname            (.gov, .ac.uk)
//   path   a whole folder name in the address (example.com/recipes/…)
//   title  words in the page title (two are needed to count on their own)

export const COLORS = ["blue", "cyan", "green", "yellow", "orange", "red", "pink", "purple", "grey"];

const w = (s) => s.trim().split(/\s+/);

export const BUILTINS = [
  {
    id: "mail", title: "Mail & chat", color: "blue",
    sites: w(`mail.google.com outlook.live.com outlook.office.com outlook.office365.com outlook.com
      mail.yahoo.com proton.me/mail mail.proton.me fastmail.com tuta.com app.tuta.com mail.zoho.com
      icloud.com/mail email.seznam.cz webmail.* calendar.google.com calendar.proton.me
      slack.com discord.com messenger.com facebook.com/messages web.whatsapp.com whatsapp.com
      web.telegram.org t.me signal.org element.io app.element.io matrix.to teams.microsoft.com
      teams.live.com teams.cloud.microsoft zoom.us meet.google.com chat.google.com webex.com
      messages.google.com wire.com`),
    hints: {
      label: w("mail webmail email inbox chat calendar mattermost rocketchat"),
      host: w("webmail"),
      path: w("webmail inbox"),
      title: w("inbox mailbox webmail unread chat calendar"),
    },
  },
  {
    id: "social", title: "Social", color: "pink",
    sites: w(`facebook.com instagram.com threads.net threads.com x.com twitter.com reddit.com redd.it
      linkedin.com tiktok.com pinterest.* snapchat.com tumblr.com bsky.app mastodon.social
      mastodon.online fosstodon.org hachyderm.io quora.com vk.com weibo.com nextdoor.com meetup.com
      lemmy.world lemmy.ml news.ycombinator.com lobste.rs`),
    hints: {
      label: w("mastodon lemmy forum forums community social"),
      host: w("forum social"),
      path: w("forum forums community"),
      title: w("forum community thread followers posts mastodon"),
    },
  },
  {
    id: "media", title: "Video & music", color: "red",
    sites: w(`youtube.com youtu.be netflix.com primevideo.com disneyplus.com hbomax.com max.com hulu.com
      vimeo.com twitch.tv dailymotion.com crunchyroll.com plex.tv app.plex.tv jellyfin.org
      spotify.com soundcloud.com music.apple.com tv.apple.com music.youtube.com deezer.com tidal.com
      bandcamp.com last.fm imdb.com letterboxd.com rottentomatoes.com trakt.tv crave.ca cbc.ca/gem
      gem.cbc.ca paramountplus.com peacocktv.com iplayer.* bbc.co.uk/iplayer csfd.cz stream.cz
      ceskatelevize.cz/porady ceskatelevize.cz/ivysilani iprima.cz voyo.nova.cz nebula.tv
      podcasts.apple.com pocketcasts.com`),
    hints: {
      label: w("video videos music radio podcast podcasts tv watch stream jellyfin plex"),
      host: w("video music podcast radio stream movie film cinema"),
      path: w("video videos watch podcast podcasts movies"),
      title: w("video videos music album song songs podcast episode trailer movie movies film stream watch season"),
    },
  },
  {
    id: "shopping", title: "Shopping", color: "orange",
    sites: w(`amazon.* ebay.* etsy.com aliexpress.* temu.com alibaba.com walmart.* target.com
      bestbuy.* costco.* newegg.* ikea.com homedepot.* lowes.* canadiantire.ca wayfair.* shein.com
      zalando.* asos.com kijiji.ca craigslist.org facebook.com/marketplace marktplaats.nl
      backmarket.* bhphotovideo.com memoryexpress.com canadacomputers.com mec.ca store.steampowered.com/cart
      alza.cz alza.sk mall.cz heureka.cz datart.cz czc.cz mironet.cz bazos.cz sbazar.cz aukro.cz
      allegro.* zbozi.cz rohlik.cz kosik.cz notino.* decathlon.* mediamarkt.* rockauto.com
      paypal.com/checkoutnow shop.app camelcamelcamel.com slickdeals.net redflagdeals.com vinted.*`),
    hints: {
      label: w("shop store eshop e-shop shopping cart checkout outlet market marketplace obchod boutique"),
      host: w("shop store eshop outlet obchod"),
      path: w("cart checkout basket shop store product products collections kosik"),
      title: w("shop store buy cart checkout basket price prices sale shipping deals discount eshop košík"),
    },
  },
  {
    id: "news", title: "News", color: "yellow",
    sites: w(`news.google.com bbc.com bbc.co.uk cnn.com nytimes.com theguardian.com washingtonpost.com
      reuters.com apnews.com cbc.ca ctvnews.ca globalnews.ca theglobeandmail.com nationalpost.com
      vancouversun.com thetyee.ca aljazeera.com economist.com ft.com wsj.com bloomberg.com npr.org
      politico.* axios.com theatlantic.com time.com france24.com dw.com euronews.com lemonde.fr
      spiegel.de zeit.de heise.de golem.de arstechnica.com theverge.com techcrunch.com wired.com
      theregister.com engadget.com bleepingcomputer.com 9to5mac.com 9to5google.com 404media.co
      idnes.cz novinky.cz seznamzpravy.cz irozhlas.cz ct24.ceskatelevize.cz denik.cz aktualne.cz
      ihned.cz respekt.cz root.cz lupa.cz zive.cz ground.news feedly.com inoreader.com`),
    hints: {
      label: w("news zpravy press"),
      host: w("news times herald tribune gazette zpravy noviny newspaper"),
      path: w("news zpravy"),
      title: w("news breaking headlines latest reports opinion editorial zprávy"),
    },
  },
  {
    id: "dev", title: "Development", color: "purple",
    sites: w(`github.com gist.github.com gitlab.com bitbucket.org codeberg.org sr.ht sourceforge.net
      stackoverflow.com stackexchange.com serverfault.com superuser.com askubuntu.com
      developer.mozilla.org developer.chrome.com developer.apple.com developer.android.com
      learn.microsoft.com devdocs.io npmjs.com pypi.org crates.io docs.rs pkg.go.dev go.dev rust-lang.org
      python.org nodejs.org typescriptlang.org react.dev w3.org caniuse.com hub.docker.com
      docs.docker.com kubernetes.io helm.sh artifacthub.io k3s.io terraform.io ansible.com
      grafana.com prometheus.io bugzilla.mozilla.org searchfox.org addons.mozilla.org
      extensionworkshop.com codepen.io jsfiddle.net codesandbox.io replit.com stackblitz.com
      console.aws.amazon.com aws.amazon.com portal.azure.com console.cloud.google.com
      cloud.google.com cloudflare.com vercel.com netlify.com digitalocean.com hetzner.com
      archlinux.org wiki.archlinux.org fedoraproject.org ubuntu.com debian.org redhat.com
      rockylinux.org proxmox.com kernel.org man7.org dev.to xda-developers.com lineageos.org`),
    hints: {
      label: w("git gitlab gitea forgejo dev developer developers api code jenkins ci registry docs"),
      host: w("developer gitlab github linux coding devops"),
      path: w("api commits pull merge_requests developers"),
      title: w("api sdk github gitlab documentation developer repository commit code kubernetes docker linux library framework"),
    },
  },
  {
    id: "docs", title: "Docs & work", color: "cyan",
    sites: w(`docs.google.com sheets.google.com slides.google.com drive.google.com keep.google.com
      office.com microsoft365.com m365.cloud.microsoft onedrive.live.com sharepoint.com onenote.com
      dropbox.com box.com notion.so notion.com atlassian.net atlassian.com trello.com asana.com
      monday.com clickup.com linear.app airtable.com miro.com figma.com canva.com lucid.app
      evernote.com overleaf.com todoist.com ticktick.com smartsheet.com basecamp.com
      proton.me/drive drive.proton.me service-now.com zendesk.com docusign.com docusign.net`),
    hints: {
      label: w("jira confluence nextcloud owncloud sharepoint citrix intranet office crm"),
      host: w("nextcloud"),
      path: w("spreadsheets presentation"),
      title: w("spreadsheet presentation document jira confluence backlog kanban sharepoint timesheet"),
    },
  },
  {
    id: "ai", title: "AI", color: "cyan",
    sites: w(`claude.ai claude.com anthropic.com chatgpt.com openai.com gemini.google.com
      aistudio.google.com notebooklm.google.com copilot.microsoft.com perplexity.ai mistral.ai
      chat.mistral.ai deepseek.com chat.deepseek.com huggingface.co ollama.com lmstudio.ai civitai.com
      midjourney.com poe.com kagi.com/assistant grok.com openrouter.ai replicate.com elevenlabs.io`),
    hints: {
      label: w("openwebui open-webui ollama comfyui llm"),
      host: w("chatgpt openai"),
      path: [],
      title: w("chatgpt llm chatbot ollama comfyui gpt"),
    },
  },
  {
    id: "money", title: "Money", color: "green",
    sites: w(`paypal.com wise.com revolut.com stripe.com interac.ca wealthsimple.com questrade.com
      td.com tdcanadatrust.com rbc.com rbcroyalbank.com scotiabank.com bmo.com cibc.com tangerine.ca
      vancity.com coastcapitalsavings.com desjardins.com chase.com bankofamerica.com wellsfargo.com
      citi.com capitalone.com americanexpress.com fidelity.com vanguard.com schwab.com
      interactivebrokers.* coinbase.com kraken.com binance.com finance.yahoo.com
      google.com/finance tradingview.com morningstar.* investing.com xe.com
      csob.cz csas.cz kb.cz rb.cz moneta.cz fio.cz airbank.cz mbank.cz unicreditbank.cz ing.*
      ynab.com quickbooks.intuit.com turbotax.intuit.com wealthsimple.com/tax`),
    hints: {
      label: w("bank banking ebanking finance invest pay billing banka"),
      host: w("bank invest finance"),
      path: w("banking finance investing"),
      title: w("bank banking invest investing stock stocks finance mortgage loan credit currency etf dividend"),
    },
  },
  {
    id: "travel", title: "Travel & maps", color: "green",
    sites: w(`google.com/maps maps.google.com maps.apple.com openstreetmap.org bing.com/maps waze.com
      mapy.cz mapy.com booking.com airbnb.* expedia.* hotels.com tripadvisor.* kayak.* skyscanner.*
      google.com/travel google.com/flights vrbo.com hostelworld.com agoda.com trip.com trivago.*
      aircanada.com westjet.com flyporter.com lufthansa.com britishairways.com klm.com airfrance.*
      ryanair.com easyjet.com wizzair.com united.com delta.com aa.com emirates.com
      flightradar24.com flightaware.com rome2rio.com seat61.com viarail.ca translink.ca bcferries.com
      idos.cz cd.cz regiojet.* dpp.cz bahn.de uber.com lyft.com bolt.eu turo.com alltrails.com
      wikivoyage.org lonelyplanet.com parks.canada.ca pc.gc.ca bcparks.ca drivebc.ca`),
    hints: {
      label: w("travel maps map hotel hotels flights booking airport"),
      host: w("travel hotel flight airline airways airport hostel tourism"),
      path: w("maps travel flights hotels directions"),
      title: w("travel hotel hotels flight flights itinerary airport map directions booking tourism vacation destinations"),
    },
  },
  {
    id: "learn", title: "Reference", color: "blue",
    sites: w(`wikipedia.org wiktionary.org wikimedia.org wikidata.org wikihow.com britannica.com
      merriam-webster.com dictionary.com deepl.com translate.google.com archive.org scholar.google.com
      arxiv.org jstor.org researchgate.net nature.com sciencedirect.com springer.com ncbi.nlm.nih.gov
      wolframalpha.com khanacademy.org coursera.org udemy.com edx.org duolingo.com ted.com
      ifixit.com instructables.com goodreads.com gutenberg.org howstuffworks.com slovnik.seznam.cz`),
    hints: {
      label: w("wiki learn library university course courses encyclopedia dictionary"),
      host: w("wiki university academy encyclopedia dictionary library"),
      tld: w("edu ac.uk edu.au ac.nz ac.jp edu.cn"),
      path: w("wiki courses course tutorial tutorials"),
      title: w("wiki encyclopedia dictionary definition course lesson tutorial university lecture textbook translate"),
    },
  },
  {
    id: "food", title: "Food & recipes", color: "orange",
    sites: w(`allrecipes.com seriouseats.com foodnetwork.* bonappetit.com epicurious.com
      cooking.nytimes.com bbcgoodfood.com budgetbytes.com simplyrecipes.com food52.com delish.com
      kingarthurbaking.com yummly.com opentable.* resy.com yelp.* ubereats.com doordash.com
      skipthedishes.com wolt.com foodora.* damejidlo.cz recepty.cz toprecepty.cz vareni.cz apetitonline.cz`),
    hints: {
      label: w("recipes recipe food cooking kitchen restaurant menu recepty"),
      host: w("recipe food cooking kitchen restaurant recepty pizza cafe"),
      path: w("recipe recipes recepty recept menu"),
      title: w("recipe recipes cooking baking ingredients restaurant menu dinner delivery recept recepty"),
    },
  },
  {
    id: "games", title: "Games", color: "red",
    sites: w(`store.steampowered.com steamcommunity.com steampowered.com steamdb.info epicgames.com gog.com
      itch.io xbox.com playstation.com nintendo.com ea.com ubisoft.com battle.net blizzard.com
      riotgames.com roblox.com minecraft.net ign.com gamespot.com polygon.com kotaku.com
      pcgamer.com eurogamer.net rockpapershotgun.com nexusmods.com howlongtobeat.com
      speedrun.com protondb.com isthereanydeal.com chess.com lichess.org boardgamegeek.com`),
    hints: {
      label: w("game games gaming play"),
      host: w("game gaming gamer"),
      path: w("games gaming"),
      title: w("game games gaming gameplay walkthrough playstation xbox nintendo steam multiplayer"),
    },
  },
  {
    id: "sports", title: "Sports", color: "yellow",
    sites: w(`espn.com tsn.ca sportsnet.ca nhl.com nba.com nfl.com mlb.com mlssoccer.com fifa.com uefa.com
      formula1.com motogp.com wrc.com skysports.com theathletic.com nytimes.com/athletic
      flashscore.* livesport.cz sofascore.com strava.com garmin.com connect.garmin.com
      isport.blesk.cz sport.cz bbc.com/sport bbc.co.uk/sport olympics.com ufc.com`),
    hints: {
      label: w("sport sports football hockey soccer"),
      host: w("sport football hockey soccer basketball"),
      path: w("sport sports"),
      title: w("sport sports football hockey soccer basketball league scores standings match playoffs"),
    },
  },
  {
    id: "health", title: "Health", color: "pink",
    sites: w(`mayoclinic.org webmd.com healthline.com medlineplus.gov nhs.uk who.int cdc.gov
      healthlinkbc.ca clevelandclinic.org my.clevelandclinic.org drugs.com medicalnewstoday.com
      examine.com myfitnesspal.com nzip.cz ulekare.cz`),
    hints: {
      label: w("health clinic pharmacy medical hospital"),
      host: w("health clinic pharmacy medical hospital dental lekarna"),
      path: w("health"),
      title: w("health symptoms treatment medical clinic doctor pharmacy hospital medicine"),
    },
  },
  {
    id: "gov", title: "Government", color: "grey",
    sites: w(`canada.ca gc.ca gov.bc.ca icbc.com vancouver.ca gov.uk usa.gov europa.eu gov.cz mvcr.cz
      portal.gov.cz mojedatovaschranka.cz irs.gov`),
    hints: {
      label: [], host: [], path: [],
      tld: w("gov gov.uk gov.au gov.cz gc.ca gov.sk gouv.fr govt.nz mil"),
      title: w("government ministry municipality permit passport"),
    },
  },
  {
    id: "lan", title: "Local network", color: "grey",
    // Private IP ranges, localhost, single-word hostnames and local suffixes
    // are recognised in match.js, so there is nothing to list here.
    sites: w("ts.net"),
    hints: { label: [], host: [], path: [], title: [] },
    localNetwork: true,
  },
];

export const BUILTIN_BY_ID = new Map(BUILTINS.map((g) => [g.id, g]));

/** What the "ts.net"-style special group covers, for the settings page. */
export const LOCAL_NETWORK_NOTE =
  "localhost, private IP addresses, one-word hostnames, and names ending in .local, .lan, .home, .internal or .home.arpa";
