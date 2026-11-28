// Generated from examples/everyday.
const everydayPlans = {
  "bili_watch": {
    "v": 1,
    "n": {
      "bili.search": {
        "keyword": "陶艺"
      },
      "bili.video": {
        "id": "@bili.search.id"
      }
    }
  },
  "film": {
    "v": 1,
    "n": {
      "imdb.search": {
        "query": "Dune"
      },
      "imdb.title": {
        "id": "@imdb.search.imdbId"
      }
    }
  },
  "papers": {
    "v": 1,
    "n": {
      "ax.recent": {
        "category": "cs.LG"
      },
      "ax.paper": {
        "id": "@ax.recent.id"
      }
    }
  },
  "repos": {
    "v": 1,
    "n": {
      "gh.trending": {
        "language": "Rust"
      },
      "hn.search": {
        "query": "@gh.trending.title"
      }
    }
  },
  "train": {
    "v": 1,
    "n": {
      "rail.search": {
        "from": "北京南",
        "to": "天津",
        "date": "2026-12-01"
      },
      "rail.stops": {
        "train-no": "@rail.search.train_no",
        "from": "@rail.search.from",
        "to": "@rail.search.to",
        "date": "@rail.search.date"
      }
    }
  },
  "watch": {
    "v": 1,
    "n": {
      "em.quote": {
        "symbols": "AAPL,AMD"
      },
      "em.kline": {
        "symbol": "@em.quote.symbol"
      },
      "news": {
        "keyword": "@em.quote.company"
      }
    }
  },
  "wiki": {
    "v": 2,
    "n": {
      "wiki.search": {
        "query": "太空望远镜",
        "lang": "zh"
      },
      "wiki.summary": {
        "title": "@wiki.search.title",
        "lang": "zh"
      }
    }
  },
  "xhs_media": {
    "v": 5,
    "n": {
      "xhs.search": {
        "keyword": "陶艺"
      },
      "xiaohongshu.download": {
        "note-id": "@xhs.search.id"
      }
    }
  },
  "xhs_read": {
    "v": 1,
    "n": {
      "xhs.search": {
        "keyword": "陶艺"
      },
      "xhs.note": {
        "id": "@xhs.search.id"
      }
    }
  }
};
