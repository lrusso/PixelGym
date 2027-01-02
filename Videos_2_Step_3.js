// makes the last step of the second advertising video of pixel gym: Videos_2_Step_3_ES.mp4 and Videos_2_Step_3_EN.mp4
// to use it: node Videos_2_Step_3.js (the videos are written next to this file, replacing the ones that are there)
// it needs a mac with node, google chrome and ffmpeg, and it must be in the folder of the game, with Videos_2_Step_2.mp4
//
// 1) the bar of the game is drawn on top of the video of the woman, and the points go up with every hit
// 2) after that video comes the closing card, in each language
// 3) the music, the sound of the hits and the instructor are mixed
// 4) ffmpeg joins everything at 1080 x 1920
var fs = require("fs")
var http = require("http")
var os = require("os")
var path = require("path")
var childProcess = require("child_process")

var FOLDER = __dirname // the folder of the game, where this file is
var WOMAN_VIDEO = path.join(FOLDER, "Videos_2_Step_2.mp4")
var CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
var TEMP_FOLDER = path.join(os.tmpdir(), "Videos_2_Step_3")
var LANGUAGES = ["es", "en"]

var WOMAN_FRAMES = 240 // frames of the video of the woman: 10 seconds, at 24 per second
var CARD_FRAMES = 540 // frames of the closing card: 9 seconds, at 60 per second
var TOTAL_SECONDS = 19
// frames of the video of the woman where a balloon gets green. in the last one there are two balloons
var HITS = [27, 51, 75, 98, 122, 145, 169, 194, 217]
var INSTRUCTOR = "audio_instructor_2" // what the instructor says in the last hit
var PAGES_PER_LANGUAGE = 3 // pages drawing at the same time, for each language
var CHUNK = 20 // frames that a page draws in a row

// ---------------------------------------------------------------- the bar of the game and the closing card (runs in the page)
function startPage(images, language) {
  var X = {}
  var W = 1080
  var H = 1920
  var K = W / 320

  function smooth(a, b, x) {
    x = Math.max(0, Math.min(1, (x - a) / (b - a)))
    return x * x * (3 - 2 * x)
  }
  function easeOut(x) {
    x = Math.max(0, Math.min(1, x))
    return 1 - Math.pow(1 - x, 3)
  }

  function drawHeart(g, x, y) {
    var p = new Path2D(
      "M16 29 C6 21 1.6 16 1.6 10.6 C1.6 6 5 2.8 9 2.8 C12 2.8 14.6 4.4 16 7.2 C17.4 4.4 20 2.8 23 2.8 C27 2.8 30.4 6 30.4 10.6 C30.4 16 26 21 16 29 Z"
    )
    var r = g.createRadialGradient(11, 9, 1, 15, 14, 18)

    r.addColorStop(0, "#ff6a4a")
    r.addColorStop(0.45, "#ee2a14")
    r.addColorStop(1, "#c4120a")
    g.save()
    g.translate(x, y)
    g.save()
    g.translate(2, 2)
    g.fillStyle = "#000"
    g.fill(p)
    g.restore()
    g.fillStyle = r
    g.fill(p)
    g.fillStyle = "rgba(255,255,255,.55)"
    g.beginPath()
    g.ellipse(8.6, 8.4, 3.4, 2, -0.7, 0, 7)
    g.fill()
    g.restore()
  }
  // the bar, in units of the game (320 x 64) and with its own images
  function drawBar(g, points) {
    g.drawImage(X.imageGameBackground, 0, 0, 320, 64)
    g.fillStyle = "rgba(0,0,0,.65)"
    g.fillRect(0, 0, 320, 64)
    g.drawImage(X.imageButton, 5, 11, 49, 46.5)
    g.drawImage(X.imageGoBack, 17, 21, 24, 24)
    g.drawImage(X.imageGameOverScoreBox, 61, 11, 132, 45)
    g.drawImage(X.imageGameOverScoreBox, 205, 11, 105, 45)
    g.save()
    g.translate(127, 33.4)
    g.scale(1, 1.13)
    g.font = "25px 'Arial Black'"
    g.textAlign = "center"
    g.textBaseline = "alphabetic"
    g.fillStyle = "#007fe6"
    g.fillText(String(points), 0, 9)
    g.restore()
    ;[210.5, 240.5, 270.5].forEach(function (x) {
      drawHeart(g, x, 17)
    })
  }
  // the last frame of the woman, with the bar: it is what gets blurry when the card appears
  function drawLastFrame(g) {
    g.save()
    g.scale(K, K)
    g.imageSmoothingQuality = "high"
    g.drawImage(X.lastFrame, 0, 0, W / K, H / K)
    drawBar(g, 10)
    g.restore()
  }

  function drawCardBackground(g, t) {
    // one even color, and slow waves that only make it lighter: nothing is darker than the base
    g.fillStyle = "#2f7f78"
    g.fillRect(0, 0, W, H)
    ;[
      [0.2, 0.5, 0],
      [0.42, 0.42, 1.9],
      [0.64, 0.55, 3.6],
      [0.83, 0.47, 5.1],
    ].forEach(function (q) {
      g.beginPath()
      g.moveTo(-20, H + 20)
      for (var x = -20; x <= W + 20; x = x + 10) {
        g.lineTo(
          x,
          H * q[0] +
            95 * Math.sin(x / 400 + t * q[1] * 1.5 + q[2]) +
            34 * Math.sin(x / 210 - t * q[1] + q[2])
        )
      }
      g.lineTo(W + 20, H + 20)
      g.closePath()
      g.fillStyle = "rgba(255,255,255,0.045)"
      g.fill()
    })
  }
  // the slogan as the menu of the game says it, in each language
  var SLOGAN = {
    es: [
      "Aerobics con tu c\u00e1mara.",
      "F\u00e1cil, ",
      "r\u00e1pido ",
      "y gratis.",
    ],
    en: ["Aerobics with your camera.", "Easy, ", "fast ", "and free."],
  }[language]
  function drawCard(g, t) {
    // closing card: t = seconds since it started
    drawCardBackground(g, t)
    g.save()
    g.imageSmoothingQuality = "high"
    var a = easeOut((t - 0.3) / 0.8)
    var b = easeOut((t - 0.55) / 0.8)
    var c = easeOut((t - 0.95) / 0.7)
    var d = smooth(5.4, 6, t)

    if (a > 0) {
      g.save()
      g.globalAlpha = a
      g.translate(W / 2, 620)
      g.scale(0.86 + 0.14 * a, 0.86 + 0.14 * a)
      g.save()
      g.fillStyle = "#8562A6"
      g.beginPath()
      g.arc(0, 0, 197, 0, 7)
      g.fill()
      g.restore()
      g.drawImage(X.icon, -200, -200, 400, 400)
      g.restore()
    }
    if (b > 0) {
      g.save()
      g.globalAlpha = b
      g.translate(W / 2, 985 + 34 * (1 - b))
      g.drawImage(X.title, -430, -109, 860, 218)
      g.restore()
    }
    if (c > 0) {
      g.save()
      g.globalAlpha = c * 0.7
      g.fillStyle = "#fff"
      g.fillRect(W / 2 - 60 * c, 1130, 120 * c, 4)
      g.restore()
    }
    // the slogan of the game fades in, and after it the page does
    g.textAlign = "center"
    g.fillStyle = "#fff"
    // one part per second, each one already in its final place
    g.font = "500 62px 'Avenir Next'"
    g.globalAlpha = smooth(1.4, 2, t)
    g.fillText(SLOGAN[0], W / 2, 1240)
    var p = SLOGAN.slice(1)
    var x = W / 2 - g.measureText(p.join("")).width / 2

    g.textAlign = "left"
    p.forEach(function (w, i) {
      g.globalAlpha = smooth(2.4 + i, 3 + i, t)
      g.fillText(w, x + g.measureText(p.slice(0, i).join("")).width, 1324)
    })
    g.textAlign = "center"
    if (d > 0) {
      g.globalAlpha = d
      g.font = "700 88px 'Avenir Next'"
      g.fillText("PixelGym.com", W / 2, 1502)
    }
    g.restore()
  }
  var BLUR_CANVAS = null
  function drawFrame(g, n) {
    var t = n / 60
    var k = smooth(0, 0.55, t)

    if (k >= 1) {
      return drawCard(g, t)
    }
    if (k <= 0) {
      return drawLastFrame(g)
    }
    // the video gets blurry while the card appears
    if (!BLUR_CANVAS) {
      BLUR_CANVAS = document.createElement("canvas")
      BLUR_CANVAS.width = W
      BLUR_CANVAS.height = H
    }
    var q = BLUR_CANVAS.getContext("2d")
    var z = 1 + 0.09 * k

    drawLastFrame(q)
    g.save()
    g.filter = "blur(" + (26 * k).toFixed(1) + "px)"
    g.drawImage(BLUR_CANVAS, (-W * (z - 1)) / 2, (-H * (z - 1)) / 2, W * z, H * z)
    g.restore()
    drawCard(q, t)
    g.save()
    g.globalAlpha = k
    g.drawImage(BLUR_CANVAS, 0, 0)
    g.restore()
  }

  // everything is loaded before the first frame
  window.ready = async function () {
    await Promise.all(
      Object.keys(images).map(function (k) {
        return new Promise(function (r) {
          X[k] = new Image()
          X[k].onload = r
          X[k].src = images[k]
        })
      })
    )
    await Promise.all(
      ["25px 'Arial Black'", "500 62px 'Avenir Next'", "700 88px 'Avenir Next'"].map(
        function (f) {
          return document.fonts.load(f)
        }
      )
    )
    return true
  }
  // the image of the bar, with these points
  window.barImage = function (points) {
    var c = document.createElement("canvas")
    c.width = W
    c.height = 64 * K
    var g = c.getContext("2d")

    g.scale(K, K)
    g.imageSmoothingQuality = "high"
    drawBar(g, points)
    return c.toDataURL("image/png")
  }
  // in this frame google chrome draws the top edge of the icon in one of two ways, at random, and only
  // these 32 pixels change a little. they are always painted, so the videos are always the same
  var EDGE_FRAME = 22
  var EDGE = {
    es: "567e7c567e7d577d7d587d7e597d7e5a7d7e5a7c7e5a7c7f5b7d7f5c7c805c7c805d7c805d7c805d7c805d7c805d7c805d7c805d7c805d7d805d7d805d7d805c7d815d7d815c7d805b7d805b7d7f5a7e7f5a7e7f597e7f587e7f577f7e577f7d",
    en: "557e7c557e7c557e7c567e7c567e7c577e7d587d7e597d7e597d7f5a7d7f5a7d7f5b7d7f5b7d7f5b7d7f5b7d7f5b7d7f5c7d7f5c7d7f5c7d7f5b7d7f5b7d7f5a7d7f5a7d7f5a7e7f5a7e7f597e7f587f7e577f7d577f7d567f7d567f7d567f7d",
  }[language]
  function paintEdge(g) {
    for (var i = 0; i < 32; i++) {
      g.fillStyle = "#" + EDGE.slice(i * 6, i * 6 + 6)
      g.fillRect(524 + i, 444, 1, 1)
    }
  }
  // draws one frame of the card and sends it to this script
  function sendFrame(n) {
    return new Promise(function (resolve, reject) {
      var c = document.getElementById("c")
      var g = c.getContext("2d", { alpha: false })

      drawFrame(g, n)
      if (n == EDGE_FRAME) {
        paintEdge(g)
      }
      c.toBlob(
        function (b) {
          fetch("/" + language + "/" + n, { method: "POST", body: b }).then(
            resolve,
            reject
          )
        },
        "image/jpeg",
        0.96
      )
    })
  }
  window.sendFrames = async function (from, to) {
    for (var n = from; n < to; n++) {
      await sendFrame(n)
    }
    return true
  }
}

// ---------------------------------------------------------------- helpers
function wait(ms) {
  return new Promise(function (r) {
    setTimeout(r, ms)
  })
}
function fail(e) {
  // eslint-disable-next-line
  console.log("Failed:", e.message)
  process.exit(1)
}
// runs ffmpeg until it ends, and returns what it writes
function runFfmpeg(values, input) {
  var r = childProcess.spawnSync("ffmpeg", ["-v", "error"].concat(values), {
    input: input,
    maxBuffer: 1 << 28,
  })
  if (r.status !== 0) {
    throw r.error || new Error(String(r.stderr))
  }
  return r.stdout
}

// an image or a sound that the game has inside. the voices are twice: first in english, and then in spanish
function resource(gameHtml, name, which) {
  var r = new RegExp(
    "\\b" + name + '\\s*[=:]\\s*"(data:[a-z]+/[a-z0-9+.-]+;base64,[^"]+)"',
    "g"
  )
  var m
  var a = []

  while ((m = r.exec(gameHtml))) {
    a.push(m[1])
  }
  if (!a[which || 0]) {
    throw new Error("the game does not have " + name)
  }
  return a[which || 0]
}
function bytes(data) {
  return Buffer.from(data.slice(data.indexOf(",") + 1), "base64")
}

// opens chrome without a window, and talks to it through two pipes: when this script ends, chrome closes too
function openChrome() {
  var p = childProcess.spawn(
    CHROME,
    [
      "--headless=new",
      "--remote-debugging-pipe",
      "--user-data-dir=" + path.join(TEMP_FOLDER, "chrome"),
      "--no-first-run",
      "--hide-scrollbars",
      "--mute-audio",
      "--force-color-profile=srgb",
      "--lang=en-US",
      "--disable-extensions",
      "--disable-sync",
      "--disable-background-networking",
      "--disable-background-timer-throttling",
      "--disable-backgrounding-occluded-windows",
      "--disable-renderer-backgrounding",
      "--disable-ipc-flooding-protection",
      "--disable-dev-shm-usage",
      "--password-store=basic",
      "--use-mock-keychain",
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] }
  )
  var id = 0
  var pending = {}
  var rest = []
  var closed = new Promise(function (r) {
    p.on("exit", r)
  })

  p.on("error", fail)
  p.stdio[3].on("error", function () {})
  closed.then(function () {
    Object.keys(pending).forEach(function (k) {
      pending[k][1](new Error("chrome was closed"))
    })
  })
  p.stdio[4].on("data", function (d) {
    for (var i; (i = d.indexOf(0)) >= 0; d = d.subarray(i + 1)) {
      rest.push(d.subarray(0, i))
      receive(JSON.parse(Buffer.concat(rest).toString()))
      rest = []
    }
    rest.push(d)
  })
  function receive(m) {
    var e = pending[m.id]
    if (!e) {
      return
    }
    delete pending[m.id]
    if (m.error) {
      e[1](new Error(m.error.message))
    } else {
      e[0](m.result)
    }
  }
  function send(method, values, session) {
    return new Promise(function (resolve, reject) {
      id = id + 1
      pending[id] = [resolve, reject]
      p.stdio[3].write(
        JSON.stringify({
          id: id,
          method: method,
          params: values || {},
          sessionId: session,
        }) + "\0"
      )
    })
  }
  return {
    // opens a page, and returns the function that runs code in it
    openPage: async function (url) {
      var t = (await send("Target.createTarget", { url: url })).targetId
      var s = (await send("Target.attachToTarget", { targetId: t, flatten: true }))
        .sessionId

      return async function (code) {
        var r = await send(
          "Runtime.evaluate",
          { expression: code, awaitPromise: true, returnByValue: true },
          s
        )
        if (r.exceptionDetails) {
          throw new Error(
            (r.exceptionDetails.exception || {}).description ||
              r.exceptionDetails.text
          )
        }
        return r.result.value
      }
    },
    close: function () {
      send("Browser.close").catch(function () {})
      return closed
    },
  }
}

// ---------------------------------------------------------------- the sound
var HZ = 48000
// the samples of a sound: left, right, left, right...
function readSound(data) {
  // it is read from a file and not from a pipe, because from a pipe ffmpeg leaves a bit of noise at the end
  var file = path.join(TEMP_FOLDER, "sound.mp3")
  fs.writeFileSync(file, bytes(data))
  var b = runFfmpeg([
    "-i",
    file,
    "-ac",
    "2",
    "-ar",
    String(HZ),
    "-f",
    "f32le",
    "pipe:1",
  ])

  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))
}
function mixSound(gameHtml, language) {
  var n = TOTAL_SECONDS * HZ
  var music = readSound(resource(gameHtml, "musicBackground"))
  var hit = readSound(resource(gameHtml, "soundHit"))
  var instructor = readSound(
    resource(gameHtml, INSTRUCTOR, language == "es" ? 1 : 0)
  )
  var effects = new Float64Array(n * 2)
  var voice = new Float64Array(n * 2)
  var x = new Float64Array(n * 2)
  var i

  // every sound starts in the frame of the final video (60 per second) where the balloon gets green
  function add(target, sound, frame, volume) {
    var start = Math.floor((Math.round(frame * 2.5) / 60) * HZ) * 2
    for (var k = 0; k < sound.length && start + k < n * 2; k++) {
      target[start + k] = target[start + k] + sound[k] * volume
    }
  }
  HITS.forEach(function (f) {
    add(effects, hit, f, 2)
  })
  add(voice, instructor, HITS[HITS.length - 1], 1.5)
  // the music goes down a little while the instructor talks
  var w = Math.floor(0.12 * HZ)
  var talking = new Uint8Array(n)
  var sum = 0
  var peak = 0
  var fadeOut = 2 * HZ
  var fadeIn = Math.floor(0.02 * HZ)

  for (i = 0; i < n; i++) {
    talking[i] =
      Math.max(Math.abs(voice[i * 2]), Math.abs(voice[i * 2 + 1])) > 0.02 ? 1 : 0
  }
  for (i = 0; i < w / 2 - 1; i++) {
    sum = sum + talking[i]
  }
  for (i = 0; i < n; i++) {
    sum = sum + ((talking[i + w / 2 - 1] || 0) - (talking[i - w / 2 - 1] || 0))
    var v = 0.36 * (1 - 0.45 * Math.min(1, sum / w))
    if (i >= n - fadeOut) {
      v *= Math.pow(1 - (i - (n - fadeOut)) / (fadeOut - 1), 1.5)
    }
    if (i < fadeIn) {
      v *= i / (fadeIn - 1)
    }
    for (var c = i * 2; c < i * 2 + 2; c++) {
      x[c] = (music[c] || 0) * v + effects[c] * 0.42 + voice[c] * 0.75
      peak = Math.max(peak, Math.abs(x[c]))
    }
  }
  var b = Buffer.alloc(44 + n * 4)
  b.write("RIFF", 0)
  b.writeUInt32LE(36 + n * 4, 4)
  b.write("WAVEfmt ", 8)
  b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20)
  b.writeUInt16LE(2, 22)
  b.writeUInt32LE(HZ, 24)
  b.writeUInt32LE(HZ * 4, 28)
  b.writeUInt16LE(4, 32)
  b.writeUInt16LE(16, 34)
  b.write("data", 36)
  b.writeUInt32LE(n * 4, 40)
  for (i = 0; i < n * 2; i++) {
    if (peak > 1) {
      x[i] = Math.tanh(x[i] * 1.05) / Math.tanh(1.05)
    }
    b.writeInt16LE(
      Math.trunc(Math.max(-0.97, Math.min(0.97, x[i])) * 32767),
      44 + i * 2
    )
  }
  return b
}

// ---------------------------------------------------------------- the video
var TO_BT709 = "out_color_matrix=bt709:out_range=tv"
var BT709 =
  "setparams=range=tv:colorspace=bt709:color_primaries=bt709:color_trc=bt709"
var ROUNDED = "flags=accurate_rnd+full_chroma_int"
var ENLARGED =
  "scale=1080:1920:flags=lanczos+accurate_rnd+full_chroma_int:in_color_matrix=bt601:in_range=tv:"

// the last frame of the woman, as an image for the page
function readLastFrame() {
  return (
    "data:image/png;base64," +
    runFfmpeg([
      "-i",
      WOMAN_VIDEO,
      "-vf",
      "select='eq(n," +
        (WOMAN_FRAMES - 1) +
        ")'," +
        ENLARGED +
        "out_range=pc,format=rgb24",
      "-frames:v",
      "1",
      "-c:v",
      "png",
      "-f",
      "image2pipe",
      "pipe:1",
    ]).toString("base64")
  )
}
// ffmpeg receives the bars, and the frames of the card in order while they are drawn
function makeVideo(file, bars) {
  var p = childProcess.spawn(
    "ffmpeg",
    [
      "-v",
      "error",
      "-y",
      "-i",
      WOMAN_VIDEO,
      "-f",
      "image2pipe",
      "-framerate",
      "24",
      "-c:v",
      "png",
      "-i",
      "pipe:3",
      "-f",
      "image2pipe",
      "-framerate",
      "60",
      "-c:v",
      "mjpeg",
      "-i",
      "pipe:0",
      "-filter_complex",
      [
        // the last image is repeated and then cut, because ffmpeg sometimes loses the one at the very end
        "[0:v]tpad=stop_mode=clone:stop=4," +
          ENLARGED +
          TO_BT709 +
          "," +
          BT709 +
          ",format=yuv420p[woman]",
        "[1:v]scale=in_range=pc:" +
          TO_BT709 +
          ":" +
          ROUNDED +
          ",format=yuv420p[bar]",
        "[woman][bar]overlay=0:0:format=yuv420:eof_action=repeat,fps=60:round=near,trim=end_frame=600,setsar=1,setpts=N/60/TB[game]",
        "[2:v]scale=in_range=pc:in_color_matrix=bt601:" +
          TO_BT709 +
          ",format=yuv420p,setsar=1," +
          BT709 +
          "[card]",
        "[game][card]concat=n=2:v=1:a=0[video]",
      ].join(";"),
      "-map",
      "[video]",
      "-r",
      "60",
      "-c:v",
      "libx264",
      "-preset",
      "medium",
      "-crf",
      "17",
      "-profile:v",
      "high",
      "-colorspace",
      "bt709",
      "-color_primaries",
      "bt709",
      "-color_trc",
      "bt709",
      "-color_range",
      "tv",
      file,
    ],
    { stdio: ["pipe", "ignore", "inherit", "pipe"] }
  )
  var next = 0
  var frames = {}

  p.stdin.on("error", function () {})
  p.stdio[3].on("error", function () {})
  p.stdio[3].end(bars)
  return {
    addFrame: function (n, jpg) {
      frames[n] = jpg
      while (frames[next]) {
        p.stdin.write(frames[next])
        delete frames[next]
        next = next + 1
      }
      if (next == CARD_FRAMES) {
        p.stdin.end()
      }
    },
    done: new Promise(function (resolve, reject) {
      p.on("error", reject)
      p.on("exit", function (c) {
        if (c) {
          reject(new Error("ffmpeg failed"))
        } else {
          resolve()
        }
      })
    }),
  }
}

// the finished video: the same image, and the sound
function addSound(file, wav, result) {
  runFfmpeg(
    [
      "-y",
      "-i",
      file,
      "-i",
      "pipe:0",
      "-map",
      "0:v",
      "-map",
      "1:a",
      "-c:v",
      "copy",
      "-af",
      "volume=5.6dB,alimiter=limit=0.84:level=disabled",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-ar",
      "48000",
      "-movflags",
      "+faststart",
      result,
    ],
    wav
  )
}

// ---------------------------------------------------------------- the pages
function pageHtml(gameHtml, lastFrame, language) {
  var images = {
    icon:
      "data:image/svg+xml;base64," +
      fs.readFileSync(path.join(FOLDER, "PixelGymFavIcon.svg")).toString("base64"),
    title: TITLE,
    lastFrame: lastFrame,
  }
  ;[
    "imageGameBackground",
    "imageButton",
    "imageGoBack",
    "imageGameOverScoreBox",
  ].forEach(function (n) {
    images[n] = resource(gameHtml, n)
  })
  return (
    "<!DOCTYPE html><meta charset=utf-8><canvas id=c width=1080 height=1920></canvas><script>" +
    startPage +
    "\nstartPage(" +
    JSON.stringify(images) +
    "," +
    JSON.stringify(language) +
    ")</" +
    "script>"
  )
}
async function openReadyPage(chrome, url) {
  var evaluate = await chrome.openPage(url)
  var deadline = Date.now() + 30000

  while (!(await evaluate("!!window.sendFrames"))) {
    if (Date.now() > deadline) {
      throw new Error("the page took too long")
    }
    await wait(100)
  }
  await evaluate("ready()")
  return evaluate
}
// one bar for every frame of the woman, with the points of that moment
async function drawBars(chrome, url) {
  var evaluate = await openReadyPage(chrome, url)
  var images = {}
  var bars = []

  for (var n = 0; n < WOMAN_FRAMES; n++) {
    var points = 0
    for (var i = 0; i < HITS.length; i++) {
      if (n >= HITS[i]) {
        points = points + (i == HITS.length - 1 ? 2 : 1)
      }
    }
    if (!images[points]) {
      images[points] = bytes(await evaluate("barImage(" + points + ")"))
    }
    bars.push(images[points])
  }
  return Buffer.concat(bars)
}
// every page always draws the same frames, because the blurry ones keep a bit of the frame before
async function drawCards(chrome, url) {
  var workers = []

  for (var i = 0; i < PAGES_PER_LANGUAGE; i++) {
    workers.push(worker(i * CHUNK))
  }
  async function worker(first) {
    var evaluate = await openReadyPage(chrome, url)

    for (var n = first; n < CARD_FRAMES; n = n + CHUNK * PAGES_PER_LANGUAGE) {
      await evaluate("sendFrames(" + n + "," + (n + CHUNK) + ")")
    }
  }
  await Promise.all(workers)
}

function resultPath(language) {
  return path.join(FOLDER, "Videos_2_Step_3_" + language.toUpperCase() + ".mp4")
}

async function main() {
  fs.mkdirSync(TEMP_FOLDER, { recursive: true })
  var gameHtml = fs.readFileSync(path.join(FOLDER, "index.html"), "utf8")
  var lastFrame = readLastFrame()
  var pages = {}
  var videos = {}

  var server = http.createServer(function (q, r) {
    if (q.method == "POST") {
      var d = []
      var u = q.url.split("/")

      q.on("data", function (x) {
        d.push(x)
      })
      q.on("end", function () {
        videos[u[1]].addFrame(+u[2], Buffer.concat(d))
        r.end("ok")
      })
      return
    }
    r.writeHead(pages[q.url] ? 200 : 404, { "content-type": "text/html" })
    r.end(pages[q.url] || "")
  })
  await new Promise(function (r) {
    server.listen(0, "127.0.0.1", r)
  })
  var url = "http://localhost:" + server.address().port + "/"
  var chrome = openChrome()

  // eslint-disable-next-line
  console.log("Making the videos...")
  LANGUAGES.forEach(function (i) {
    pages["/" + i] = pageHtml(gameHtml, lastFrame, i)
  })
  var bars = await drawBars(chrome, url + LANGUAGES[0])

  // first the image, and then the sound is added without touching the image
  await Promise.all(
    LANGUAGES.map(async function (i) {
      var file = path.join(TEMP_FOLDER, i + ".mp4")

      videos[i] = makeVideo(file, bars)
      await Promise.all([drawCards(chrome, url + i), videos[i].done])
      addSound(file, mixSound(gameHtml, i), resultPath(i))
      fs.unlinkSync(file)
    })
  )
  await chrome.close()
  server.close()
  // eslint-disable-next-line
  console.log("Done: " + LANGUAGES.map(resultPath).join(" and "))
  process.exit(0)
}

// the letters of the title of the game, in white and without background
var TITLE =
  "data:image/png;base64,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"

main().catch(fail)
