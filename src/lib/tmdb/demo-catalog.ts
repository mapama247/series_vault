import type { Series } from "@/lib/types";

/**
 * Offline demo catalogue used ONLY when no TMDB credentials are configured.
 *
 * - IDs (TMDB / IMDb) are the real identifiers, so entries added in demo mode
 *   are automatically re-hydrated with live TMDB metadata and posters once a
 *   key is configured.
 * - Synopses are written for SeriesVault (not copied from TMDB).
 * - Poster paths are intentionally omitted: we never guess image URLs. The UI
 *   renders a typographic title card instead.
 * - Season/episode counts are a snapshot of finished series and may drift;
 *   TMDB is always the source of truth when available.
 */
type DemoSeed = Omit<Series, "seasons" | "posterPath" | "backdropPath" | "tvdbId" | "totalSeasons" | "totalEpisodes"> & {
  seasonEpisodes: number[];
};

const seeds: DemoSeed[] = [
  {
    tmdbId: 1396, imdbId: "tt0903747", title: "Breaking Bad", originalTitle: "Breaking Bad",
    overview: "A chemistry teacher facing a terminal diagnosis turns to manufacturing methamphetamine to secure his family's future, and discovers a frightening talent for the criminal world.",
    firstAirDate: "2008-01-20", lastAirDate: "2013-09-29", genres: ["Drama", "Crime"], networks: ["AMC"],
    seasonEpisodes: [7, 13, 13, 13, 16], episodeRunTime: 47, inProduction: false, tmdbStatus: "Ended",
    originCountry: ["US"], createdBy: ["Vince Gilligan"],
  },
  {
    tmdbId: 60059, imdbId: "tt3032476", title: "Better Call Saul", originalTitle: "Better Call Saul",
    overview: "Years before he became a criminal lawyer with a flashy billboard, Jimmy McGill was a struggling attorney trying to do the right thing — mostly.",
    firstAirDate: "2015-02-08", lastAirDate: "2022-08-15", genres: ["Crime", "Drama"], networks: ["AMC"],
    seasonEpisodes: [10, 10, 10, 10, 10, 13], episodeRunTime: 46, inProduction: false, tmdbStatus: "Ended",
    originCountry: ["US"], createdBy: ["Vince Gilligan", "Peter Gould"],
  },
  {
    tmdbId: 1398, imdbId: "tt0141842", title: "The Sopranos", originalTitle: "The Sopranos",
    overview: "A New Jersey mob boss balances the demands of his crime family with those of his actual family — and starts seeing a psychiatrist to cope with both.",
    firstAirDate: "1999-01-10", lastAirDate: "2007-06-10", genres: ["Drama", "Crime"], networks: ["HBO"],
    seasonEpisodes: [13, 13, 13, 13, 13, 21], episodeRunTime: 55, inProduction: false, tmdbStatus: "Ended",
    originCountry: ["US"], createdBy: ["David Chase"],
  },
  {
    tmdbId: 1438, imdbId: "tt0306414", title: "The Wire", originalTitle: "The Wire",
    overview: "Baltimore's drug trade, docks, city hall, schools and newsroom are examined through the eyes of the people who police them and the people who live with them.",
    firstAirDate: "2002-06-02", lastAirDate: "2008-03-09", genres: ["Crime", "Drama"], networks: ["HBO"],
    seasonEpisodes: [13, 12, 12, 13, 10], episodeRunTime: 58, inProduction: false, tmdbStatus: "Ended",
    originCountry: ["US"], createdBy: ["David Simon"],
  },
  {
    tmdbId: 1399, imdbId: "tt0944947", title: "Game of Thrones", originalTitle: "Game of Thrones",
    overview: "Noble houses scheme and wage war for control of the Iron Throne while an ancient threat gathers beyond the great Wall in the north.",
    firstAirDate: "2011-04-17", lastAirDate: "2019-05-19", genres: ["Sci-Fi & Fantasy", "Drama", "Action & Adventure"], networks: ["HBO"],
    seasonEpisodes: [10, 10, 10, 10, 10, 10, 7, 6], episodeRunTime: 57, inProduction: false, tmdbStatus: "Ended",
    originCountry: ["US"], createdBy: ["David Benioff", "D. B. Weiss"],
  },
  {
    tmdbId: 87108, imdbId: "tt7366338", title: "Chernobyl", originalTitle: "Chernobyl",
    overview: "A dramatisation of the 1986 nuclear disaster and the scientists, officials and ordinary people who fought to contain it — and the truth about it.",
    firstAirDate: "2019-05-06", lastAirDate: "2019-06-03", genres: ["Drama"], networks: ["HBO"],
    seasonEpisodes: [5], episodeRunTime: 65, inProduction: false, tmdbStatus: "Ended",
    originCountry: ["US", "GB"], createdBy: ["Craig Mazin"],
  },
  {
    tmdbId: 70523, imdbId: "tt5753856", title: "Dark", originalTitle: "Dark",
    overview: "The disappearance of a child in a small German town exposes the fractured relationships of four families — and a mystery that spans several generations.",
    firstAirDate: "2017-12-01", lastAirDate: "2020-06-27", genres: ["Drama", "Mystery", "Sci-Fi & Fantasy"], networks: ["Netflix"],
    seasonEpisodes: [10, 8, 8], episodeRunTime: 55, inProduction: false, tmdbStatus: "Ended",
    originCountry: ["DE"], createdBy: ["Baran bo Odar", "Jantje Friese"],
  },
  {
    tmdbId: 76331, imdbId: "tt7660850", title: "Succession", originalTitle: "Succession",
    overview: "The children of an ageing media titan circle the family empire, each convinced they deserve to inherit it.",
    firstAirDate: "2018-06-03", lastAirDate: "2023-05-28", genres: ["Drama", "Comedy"], networks: ["HBO"],
    seasonEpisodes: [10, 10, 9, 10], episodeRunTime: 62, inProduction: false, tmdbStatus: "Ended",
    originCountry: ["US"], createdBy: ["Jesse Armstrong"],
  },
  {
    tmdbId: 1104, imdbId: "tt0804503", title: "Mad Men", originalTitle: "Mad Men",
    overview: "In 1960s New York, a brilliant and secretive advertising creative director navigates a changing decade, a changing industry and his own invented past.",
    firstAirDate: "2007-07-19", lastAirDate: "2015-05-17", genres: ["Drama"], networks: ["AMC"],
    seasonEpisodes: [13, 13, 13, 13, 13, 13, 14], episodeRunTime: 47, inProduction: false, tmdbStatus: "Ended",
    originCountry: ["US"], createdBy: ["Matthew Weiner"],
  },
  {
    tmdbId: 67070, imdbId: "tt5687612", title: "Fleabag", originalTitle: "Fleabag",
    overview: "A sharp, grieving and frequently inappropriate Londoner talks straight to the camera as she tries to hold her life, her café and her family together.",
    firstAirDate: "2016-07-21", lastAirDate: "2019-04-08", genres: ["Comedy", "Drama"], networks: ["BBC Three"],
    seasonEpisodes: [6, 6], episodeRunTime: 26, inProduction: false, tmdbStatus: "Ended",
    originCountry: ["GB"], createdBy: ["Phoebe Waller-Bridge"],
  },
  {
    tmdbId: 67744, imdbId: "tt5290382", title: "Mindhunter", originalTitle: "Mindhunter",
    overview: "In the late 1970s, two FBI agents interview imprisoned killers to understand how they think — helping to invent modern criminal profiling.",
    firstAirDate: "2017-10-13", lastAirDate: "2019-08-16", genres: ["Crime", "Drama"], networks: ["Netflix"],
    seasonEpisodes: [10, 9], episodeRunTime: 60, inProduction: false, tmdbStatus: "Canceled",
    originCountry: ["US"], createdBy: ["Joe Penhall"],
  },
  {
    tmdbId: 4613, imdbId: "tt0185906", title: "Band of Brothers", originalTitle: "Band of Brothers",
    overview: "The men of Easy Company, 506th Parachute Infantry Regiment, from training in Georgia to the end of the war in Europe.",
    firstAirDate: "2001-09-09", lastAirDate: "2001-11-04", genres: ["War & Politics", "Drama", "Action & Adventure"], networks: ["HBO"],
    seasonEpisodes: [10], episodeRunTime: 60, inProduction: false, tmdbStatus: "Ended",
    originCountry: ["US", "GB"], createdBy: [],
  },
  {
    tmdbId: 66732, imdbId: "tt4574334", title: "Stranger Things", originalTitle: "Stranger Things",
    overview: "When a boy vanishes in a small Indiana town, his friends, family and the local police uncover secret experiments, terrifying forces and one very strange girl.",
    firstAirDate: "2016-07-15", lastAirDate: "2025-12-31", genres: ["Drama", "Sci-Fi & Fantasy", "Mystery"], networks: ["Netflix"],
    seasonEpisodes: [8, 9, 8, 9, 8], episodeRunTime: 60, inProduction: false, tmdbStatus: "Ended",
    originCountry: ["US"], createdBy: ["Matt Duffer", "Ross Duffer"],
  },
  {
    tmdbId: 83867, imdbId: "tt9253284", title: "Andor", originalTitle: "Andor",
    overview: "A thief with nothing left to lose is drawn into the early, desperate years of a rebellion against a galactic empire.",
    firstAirDate: "2022-09-21", lastAirDate: "2025-05-13", genres: ["Sci-Fi & Fantasy", "Action & Adventure", "Drama"], networks: ["Disney+"],
    seasonEpisodes: [12, 12], episodeRunTime: 45, inProduction: false, tmdbStatus: "Ended",
    originCountry: ["US"], createdBy: ["Tony Gilroy"],
  },
  {
    tmdbId: 94605, imdbId: "tt11126994", title: "Arcane", originalTitle: "Arcane",
    overview: "Two orphaned sisters end up on opposite sides of a conflict between a gleaming city of progress and the oppressed undercity beneath it.",
    firstAirDate: "2021-11-06", lastAirDate: "2024-11-23", genres: ["Animation", "Sci-Fi & Fantasy", "Action & Adventure"], networks: ["Netflix"],
    seasonEpisodes: [9, 9], episodeRunTime: 40, inProduction: false, tmdbStatus: "Ended",
    originCountry: ["US", "FR"], createdBy: ["Christian Linke", "Alex Yee"],
  },
  {
    tmdbId: 62560, imdbId: "tt4158110", title: "Mr. Robot", originalTitle: "Mr. Robot",
    overview: "A brilliant, isolated cybersecurity engineer is recruited by a mysterious anarchist to bring down the corporation he is paid to protect.",
    firstAirDate: "2015-06-24", lastAirDate: "2019-12-22", genres: ["Crime", "Drama", "Mystery"], networks: ["USA Network"],
    seasonEpisodes: [10, 12, 10, 13], episodeRunTime: 49, inProduction: false, tmdbStatus: "Ended",
    originCountry: ["US"], createdBy: ["Sam Esmail"],
  },
  {
    tmdbId: 60574, imdbId: "tt2442560", title: "Peaky Blinders", originalTitle: "Peaky Blinders",
    overview: "In post-war Birmingham, an ambitious, battle-scarred gang leader builds a criminal empire one dangerous deal at a time.",
    firstAirDate: "2013-09-12", lastAirDate: "2022-04-03", genres: ["Crime", "Drama"], networks: ["BBC Two", "BBC One"],
    seasonEpisodes: [6, 6, 6, 6, 6, 6], episodeRunTime: 58, inProduction: false, tmdbStatus: "Ended",
    originCountry: ["GB"], createdBy: ["Steven Knight"],
  },
  {
    tmdbId: 54344, imdbId: "tt2699128", title: "The Leftovers", originalTitle: "The Leftovers",
    overview: "Three years after two percent of the world's population inexplicably vanished, the people left behind struggle to find meaning in what happened.",
    firstAirDate: "2014-06-29", lastAirDate: "2017-06-04", genres: ["Drama", "Mystery"], networks: ["HBO"],
    seasonEpisodes: [10, 10, 8], episodeRunTime: 58, inProduction: false, tmdbStatus: "Ended",
    originCountry: ["US"], createdBy: ["Damon Lindelof", "Tom Perrotta"],
  },
  {
    tmdbId: 65494, imdbId: "tt4786824", title: "The Crown", originalTitle: "The Crown",
    overview: "The reign of Queen Elizabeth II, from her wedding to the early twenty-first century, and the political and personal events that shaped it.",
    firstAirDate: "2016-11-04", lastAirDate: "2023-12-14", genres: ["Drama"], networks: ["Netflix"],
    seasonEpisodes: [10, 10, 10, 10, 10, 10], episodeRunTime: 58, inProduction: false, tmdbStatus: "Ended",
    originCountry: ["GB"], createdBy: ["Peter Morgan"],
  },
  {
    tmdbId: 63351, imdbId: "tt2707408", title: "Narcos", originalTitle: "Narcos",
    overview: "The rise of the Colombian cocaine cartels and the American and Colombian agents determined to bring them down.",
    firstAirDate: "2015-08-28", lastAirDate: "2017-09-01", genres: ["Crime", "Drama"], networks: ["Netflix"],
    seasonEpisodes: [10, 10, 10], episodeRunTime: 50, inProduction: false, tmdbStatus: "Ended",
    originCountry: ["US"], createdBy: ["Chris Brancato", "Carlo Bernard", "Doug Miro"],
  },
];

export const DEMO_CATALOG: Series[] = seeds.map(({ seasonEpisodes, ...rest }) => ({
  ...rest,
  tvdbId: null,
  posterPath: null,
  backdropPath: null,
  totalSeasons: seasonEpisodes.length,
  totalEpisodes: seasonEpisodes.reduce((a, b) => a + b, 0),
  seasons: seasonEpisodes.map((count, i) => ({
    season_number: i + 1,
    episode_count: count,
    name: `Season ${i + 1}`,
    air_date: i === 0 ? rest.firstAirDate : null,
  })),
}));
