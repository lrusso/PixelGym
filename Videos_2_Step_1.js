// makes the first step of the second advertising video of pixel gym: Videos_2_Step_1.mp4
// to use it: node Videos_2_Step_1.js (the video is written next to this file, replacing the one that is there)
// it needs a mac with node, google chrome and ffmpeg
//
// it is the guide for the video with a real person: 10 seconds of white sticks doing the
// movements of the game over a black background, with the balloons where the game shows them
//
// 1) every frame is drawn with code in google chrome
// 2) ffmpeg adds the place of the bar of the game on top, and joins the frames at 1080 x 1920
var fs = require("fs")
var http = require("http")
var os = require("os")
var path = require("path")
var childProcess = require("child_process")

var VIDEO = path.join(__dirname, "Videos_2_Step_1.mp4")
var CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
var TEMP_FOLDER = path.join(os.tmpdir(), "Videos_2_Step_1")
var TOTAL_FRAMES = 600 // 10 seconds
var PAGES = 4 // pages drawing at the same time

// ---------------------------------------------------------------- the drawing (runs in the page)
function startPage() {
  // everything is a pure function of the time, in units of the game (camera area: 320 x 505)
  var W = 1080
  var H = 1704
  var K = W / 320
  // the turns: 1 top left | 2 top right | 3 bottom left | 4 bottom right | 0 both top
  var TURNS = [1, 2, 1, 1, 2, 2, 3, 4, 0].map(function (c, i) {
    return { c: c, t: 1.2 + i, f: 66 + 60 * i } // t: second of the impact, f: frame where the balloon gets green
  })
  var END_TIME = 9.32 // when she does the last pose
  var BEAT = 0.375 // seconds per beat of the music
  var FIRST_BEAT = 0.308
  var THICKNESS = 7

  function keepBetween(x, a, b) {
    return x < a ? a : x > b ? b : x
  }
  function smooth(a, b, x) {
    x = keepBetween((x - a) / (b - a), 0, 1)
    return x * x * (3 - 2 * x)
  }
  function mix(a, b, k) {
    return a + (b - a) * k
  }
  function mixPoints(a, b, k) {
    return [mix(a[0], b[0], k), mix(a[1], b[1], k)]
  }
  function rotatePoint(p, a) {
    var c = Math.cos(a)
    var s = Math.sin(a)

    return [p[0] * c - p[1] * s, p[0] * s + p[1] * c]
  }
  function addPoints(a, b) {
    return [a[0] + b[0], a[1] + b[1]]
  }
  function overshoot(x) {
    x = keepBetween(x, 0, 1)
    var k = x - 1
    return 1 + 2.1 * k * k * k + 1.1 * k * k
  }

  // how much of a hit there is at this time: pre = getting ready, s = reaching the balloon
  function hitForce(d) {
    var pre = smooth(-0.38, -0.2, d) * (1 - smooth(-0.2, -0.08, d))
    var s = 0

    if (d > -0.21 && d <= 0.02) {
      s = overshoot(Math.pow(keepBetween((d + 0.21) / 0.21, 0, 1), 1.7))
    } else if (d > 0.02 && d < 0.1) {
      s = 1
    } else if (d >= 0.1 && d < 0.46) {
      s = 1 - smooth(0.1, 0.46, d)
    }
    return [pre, s]
  }

  // where the elbow or the knee is. if the hand is too far, the arm stretches a little
  function twoBones(a, b, l1, l2, side) {
    var dx = b[0] - a[0]
    var dy = b[1] - a[1]
    var d = Math.sqrt(dx * dx + dy * dy) || 1
    var k = d > (l1 + l2) * 0.995 ? d / ((l1 + l2) * 0.995) : 1

    l1 *= k
    l2 *= k
    var x = keepBetween((l1 * l1 - l2 * l2 + d * d) / (2 * d), -l1, l1)
    var h = Math.sqrt(Math.max(0, l1 * l1 - x * x))

    return [
      a[0] + (dx / d) * x - (dy / d) * h * side,
      a[1] + (dy / d) * x + (dx / d) * h * side,
    ]
  }

  // where every part of the body is at this time
  function pose(t) {
    var b = (t - FIRST_BEAT) / BEAT
    var step = Math.abs(Math.sin(Math.PI * b))
    var odd = Math.floor(b) & 1
    var P = {}

    var root = [160 + 3.5 * Math.sin((Math.PI * b) / 2), 324 - 6 * step]
    var tilt = 0.025 * Math.sin((Math.PI * b) / 2)
    var headTilt = 0.03 * Math.sin((Math.PI * b) / 2 + 0.6)

    var footL = [138, 455 - (odd ? 7 : 1) * step]
    var footR = [182, 455 - (odd ? 1 : 7) * step]
    var footAngleL = 0
    var footAngleR = 0

    var punchL = 0
    var punchR = 0
    var kickL = 0
    var kickR = 0

    TURNS.forEach(function (e) {
      var d = t - e.t
      if (d < -0.6 || d > 0.6) {
        return
      }
      var f = hitForce(d)
      var p = f[0]
      var s = f[1]
      var side = e.c == 1 || e.c == 3 ? -1 : 1

      if (e.c == 1 || e.c == 2) {
        root = addPoints(root, [side * (4 * s - 7 * p), -40 * s + 9 * p])
        tilt = tilt + side * (0.13 * s - 0.07 * p)
        headTilt -= side * 0.05 * s
        if (side < 0) {
          punchL = Math.max(punchL, s)
          footL = addPoints(footL, [-4 * s, -20 * s])
          footR = addPoints(footR, [16 * s, -34 * s])
          footAngleR = footAngleR + 0.7 * s
        } else {
          punchR = Math.max(punchR, s)
          footR = addPoints(footR, [4 * s, -20 * s])
          footL = addPoints(footL, [-16 * s, -34 * s])
          footAngleL -= 0.7 * s
        }
      } else if (e.c == 0) {
        root = addPoints(root, [0, -50 * s + 13 * p])
        punchL = Math.max(punchL, s)
        punchR = Math.max(punchR, s)
        footL = addPoints(footL, [-22 * s, -38 * s])
        footR = addPoints(footR, [22 * s, -38 * s])
        footAngleL -= 0.5 * s
        footAngleR = footAngleR + 0.5 * s
      } else {
        root = addPoints(root, [-side * (15 * s + 3 * p), -5 * s + 7 * p])
        tilt -= side * (0.25 * s - 0.05 * p)
        headTilt = headTilt + side * 0.16 * s
        if (side < 0) {
          kickL = Math.max(kickL, s)
          footL = mixPoints(footL, [footL[0] + 10, footL[1] - 26], p)
          footL = mixPoints(footL, [80, 430], s)
          footAngleL = footAngleL + 0.15 * s
        } else {
          kickR = Math.max(kickR, s)
          footR = mixPoints(footR, [footR[0] - 10, footR[1] - 26], p)
          footR = mixPoints(footR, [240, 430], s)
          footAngleR -= 0.15 * s
        }
      }
    })
    // the last pose: both arms up in a v
    var g = smooth(END_TIME, END_TIME + 0.35, t)
    if (g > 0) {
      root = addPoints(root, [0, -3 * g])
    }
    P.root = root
    P.headTilt = tilt * 0.45 + headTilt
    P.neck = addPoints(root, rotatePoint([0, -110], tilt))
    P.head = addPoints(P.neck, rotatePoint([0, -33], P.headTilt))
    P.shoulderL = addPoints(P.neck, rotatePoint([-27, 10 - 9 * punchL], tilt))
    P.shoulderR = addPoints(P.neck, rotatePoint([27, 10 - 9 * punchR], tilt))
    // arms: guard, and the hit
    function armPose(h, side, s, other, kick) {
      var elbow = addPoints(h, rotatePoint([side * 13, 39 + 2 * step], tilt))
      var hand = addPoints(elbow, rotatePoint([-side * 17, -35 - 2 * step], tilt))

      if (other > 0) {
        elbow = mixPoints(elbow, addPoints(h, [side * 24, 30]), other * 0.9)
        hand = mixPoints(hand, addPoints(h, [side * 30, 62]), other * 0.9)
      }
      if (kick > 0) {
        elbow = mixPoints(elbow, addPoints(h, [side * 34, 14]), kick)
        hand = mixPoints(hand, addPoints(h, [side * 62, -8]), kick)
      }
      if (g > 0) {
        elbow = mixPoints(elbow, addPoints(h, [side * 32, -26]), g)
        hand = mixPoints(
          hand,
          addPoints(h, [side * (46 + 4 * Math.sin(Math.PI * b)), -72]),
          g
        )
      }
      if (s > 0) {
        var m = mixPoints(hand, [160 + side * 99, 68], s)
        var c = twoBones(h, m, 50, 47, side)

        elbow = mixPoints(elbow, c, keepBetween(s * 1.4, 0, 1))
        hand = m
      }
      // in the guard the hands go a little to the center, so the forearm is not hidden behind the arm
      var distance = Math.sqrt(
        Math.pow(hand[0] - h[0], 2) + Math.pow(hand[1] - h[1], 2)
      )
      var near = 1 - smooth(9, 34, distance)

      return [h, elbow, addPoints(hand, [-side * 11 * near, 7 * near])]
    }
    var kicking = Math.max(kickL, kickR)

    P.armL = armPose(P.shoulderL, -1, punchL, punchR * (1 - punchL), kicking)
    P.armR = armPose(P.shoulderR, 1, punchR, punchL * (1 - punchR), kicking)
    // legs, and the tip of the feet
    function legPose(hip, ankle, side, angle, kick) {
      var knee = twoBones(hip, ankle, 66, 64, -side)
      var direction =
        Math.atan2(ankle[1] - knee[1], ankle[0] - knee[0]) - Math.PI / 2
      var tip = rotatePoint([side * 15, 11], mix(angle, direction * 0.55, kick))

      return [hip, knee, ankle, addPoints(ankle, tip)]
    }
    var hipL = addPoints(root, rotatePoint([-12.5, 4], tilt * 0.5))
    var hipR = addPoints(root, rotatePoint([12.5, 4], tilt * 0.5))

    P.legL = legPose(hipL, footL, -1, footAngleL, kickL)
    P.legR = legPose(hipR, footR, 1, footAngleR, kickR)
    return P
  }

  function drawStick(g, points) {
    g.lineJoin = "round"
    g.lineCap = "round"
    g.strokeStyle = "#fff"
    g.lineWidth = THICKNESS
    g.beginPath()
    g.moveTo(points[0][0], points[0][1])
    points.slice(1).forEach(function (p) {
      g.lineTo(p[0], p[1])
    })
    g.stroke()
  }
  function drawSticks(g, t) {
    var P = pose(t)

    drawStick(g, P.legL)
    drawStick(g, P.legR)
    // the torso: neck, spine, hips and shoulders
    drawStick(g, [P.head, P.neck, P.root])
    drawStick(g, [P.legL[0], P.legR[0]])
    drawStick(g, [P.shoulderL, P.shoulderR])
    g.save()
    g.translate(P.head[0], P.head[1])
    g.rotate(P.headTilt)
    g.fillStyle = "#fff"
    g.beginPath()
    g.ellipse(0, 0, 14.5, 19.5, 0, 0, 7)
    g.fill()
    g.restore()
    drawStick(g, P.armL)
    drawStick(g, P.armR)
  }

  // the balloons, with the times that they have in the game. d = frames since the balloon got green
  function balloonAlpha(d) {
    var a = 0

    if (d >= -29 && d < 2) {
      a = Math.min(1, (d + 30) / 12)
    } else if (d >= 2 && d < 13) {
      a = (13 - d) / 12
    } else if (d >= 13 && d < 24) {
      a = (24 - d) / 72
    }
    return Math.round(a * 1000) / 1000
  }
  // the shine goes from the center to the top left corner and comes back, all the time
  function balloonShine(n) {
    var m = n + 162
    var k = Math.min(1, (m % 181) / 180)

    if (Math.floor(m / 181) % 2 == 1) {
      k = 1 - k
    }
    return Math.round(30 - 30 * Math.cos(Math.PI * k)) / 60
  }
  function drawBalloon(g, x, y, alpha, green, shine) {
    var r = g.createRadialGradient(
      x + 45 - 20 * shine,
      y + 45 - 20 * shine,
      7.5 - 6.5 * shine,
      x + 45,
      y + 45,
      37.5
    )

    r.addColorStop(0, green ? "#00E500" : "#B70000")
    r.addColorStop(1, green ? "#006600" : "#3D0000")
    g.save()
    g.globalAlpha = alpha
    g.fillStyle = r
    g.beginPath()
    g.arc(x + 45, y + 45, 37.5, 0, 7)
    g.fill()
    g.restore()
  }
  function drawBalloons(g, n) {
    TURNS.forEach(function (e) {
      var alpha = balloonAlpha(n - e.f)

      if (alpha <= 0) {
        return
      }
      ;[
        [0, 0],
        [230, 0],
        [0, 410],
        [230, 410],
      ].forEach(function (p, i) {
        if (e.c == i + 1 || (e.c == 0 && i < 2)) {
          drawBalloon(g, p[0], p[1], alpha, n >= e.f, balloonShine(n))
        }
      })
    })
  }

  function drawFrame(g, n) {
    var t = n / 60

    g.setTransform(1, 0, 0, 1, 0, 0)
    g.fillStyle = "#000"
    g.fillRect(0, 0, W, H)
    g.scale(K, K)
    // the balloons are drawn after the sticks: the hands and the feet are always behind them
    drawSticks(g, t)
    if (t <= END_TIME) {
      drawBalloons(g, n)
    }
  }
  // draws one frame and sends it to this script
  function sendFrame(n) {
    return new Promise(function (resolve, reject) {
      var c = document.getElementById("c")

      drawFrame(c.getContext("2d", { alpha: false }), n)
      c.toBlob(function (b) {
        fetch("/" + n, { method: "POST", body: b }).then(resolve, reject)
      }, "image/png")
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

// ---------------------------------------------------------------- the frames
async function drawFrames(chrome, url) {
  var next = 0
  var workers = []

  for (var i = 0; i < PAGES; i++) {
    workers.push(worker())
  }
  async function worker() {
    var evaluate = await chrome.openPage(url)
    var deadline = Date.now() + 30000

    while (!(await evaluate("!!window.sendFrames"))) {
      if (Date.now() > deadline) {
        throw new Error("the page took too long")
      }
      await wait(100)
    }
    while (next < TOTAL_FRAMES) {
      var n = next
      next = next + 10
      await evaluate("sendFrames(" + n + "," + Math.min(next, TOTAL_FRAMES) + ")")
    }
  }
  await Promise.all(workers)
}

// ---------------------------------------------------------------- the video
// ffmpeg receives the frames in order while they are drawn, so nothing is saved except the video
function makeVideo() {
  var p = childProcess.spawn(
    "ffmpeg",
    [
      "-v",
      "error",
      "-y",
      "-f",
      "image2pipe",
      "-framerate",
      "60",
      "-c:v",
      "png",
      "-i",
      "pipe:0",
      "-vf",
      // the black band on top is the place of the bar of the game
      "pad=1080:1920:0:216:black,scale=out_range=tv:out_color_matrix=bt709,format=yuv420p",
      "-c:v",
      "libx264",
      "-preset",
      "medium",
      "-crf",
      "15",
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
      "-movflags",
      "+faststart",
      VIDEO,
    ],
    { stdio: ["pipe", "ignore", "inherit"] }
  )
  var next = 0
  var frames = {}

  p.stdin.on("error", function () {})
  return {
    addFrame: function (n, png) {
      frames[n] = png
      while (frames[next]) {
        p.stdin.write(frames[next])
        delete frames[next]
        next = next + 1
      }
      if (next == TOTAL_FRAMES) {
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

async function main() {
  fs.mkdirSync(TEMP_FOLDER, { recursive: true })
  var video = makeVideo()
  var page =
    "<!DOCTYPE html><meta charset=utf-8><canvas id=c width=1080 height=1704></canvas><script>" +
    startPage +
    "\nstartPage()</" +
    "script>"

  var server = http.createServer(function (q, r) {
    if (q.method == "POST") {
      var d = []

      q.on("data", function (x) {
        d.push(x)
      })
      q.on("end", function () {
        video.addFrame(+q.url.slice(1), Buffer.concat(d))
        r.end("ok")
      })
      return
    }
    r.writeHead(q.url == "/" ? 200 : 404, { "content-type": "text/html" })
    r.end(q.url == "/" ? page : "")
  })
  await new Promise(function (r) {
    server.listen(0, "127.0.0.1", r)
  })
  var chrome = openChrome()

  // eslint-disable-next-line
  console.log("Making the video...")
  await Promise.all([
    drawFrames(chrome, "http://localhost:" + server.address().port + "/"),
    video.done,
  ])
  await chrome.close()
  server.close()
  // eslint-disable-next-line
  console.log("Done: " + VIDEO)
  process.exit(0)
}

main().catch(fail)
