"""NEON COAST - a small open-world 3D game.   pip install panda3d   then   python neon_coast.py"""
import math
import random
import sys

from direct.gui.OnscreenText import OnscreenText
from direct.showbase.ShowBase import ShowBase
from panda3d.core import (AmbientLight, CardMaker, DirectionalLight, Geom, GeomNode,
                          GeomTriangles, GeomVertexData, GeomVertexFormat, GeomVertexWriter,
                          KeyboardButton, LineSegs, NodePath, TextNode, Vec3)

ROAD, GRID, LIMIT = 40, 4, 170   # road spacing, roads each side of centre, world edge


def make_box():
    data = GeomVertexData("box", GeomVertexFormat.getV3n3(), Geom.UHStatic)
    vw, nw = GeomVertexWriter(data, "vertex"), GeomVertexWriter(data, "normal")
    tris, i = GeomTriangles(Geom.UHStatic), 0
    for axis in range(3):
        for sign in (-1, 1):
            n, u, v = Vec3(0, 0, 0), Vec3(0, 0, 0), Vec3(0, 0, 0)
            n[axis], u[(axis + 1) % 3], v[(axis + 2) % 3] = sign, 1, sign
            for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                vw.addData3((n + u * a + v * b) * 0.5)
                nw.addData3(n)
            tris.addVertices(i, i + 1, i + 2)
            tris.addVertices(i, i + 2, i + 3)
            i += 4
    geom = Geom(data)
    geom.addPrimitive(tris)
    node = GeomNode("box")
    node.addGeom(geom)
    return NodePath(node)


def heading_to(dx, dy):
    return math.degrees(math.atan2(-dx, dy))


def forward(h):
    r = math.radians(h)
    return -math.sin(r), math.cos(r)


class Actor:
    def __init__(self, node, x, y, h=0, radius=0.6):
        self.node, self.x, self.y, self.h, self.r = node, x, y, h, radius
        self.speed, self.down, self.target = 0.0, 0.0, None
        self.sync()

    def sync(self):
        self.node.setPos(self.x, self.y, 0)
        self.node.setH(self.h)

    def dist(self, other):
        return math.hypot(self.x - other.x, self.y - other.y)


class Game(ShowBase):
    def __init__(self):
        super().__init__()
        self.disableMouse()
        self.box_model = make_box()
        self.walls = []
        random.seed(7)
        self.build_city()
        random.seed()
        self.setup_lights()
        self.setup_hud()
        self.traffic, self.peds, self.cops = [], [], []
        self.reset()
        self.accept("escape", sys.exit)
        self.accept("f", self.toggle_car)
        self.accept("space", self.shoot)
        self.accept("r", self.reset)
        self.taskMgr.add(self.update, "update")

    # ---------- world ----------
    def box(self, parent, pos, size, color):
        b = self.box_model.copyTo(parent)
        b.setPos(*pos)
        b.setScale(*size)
        b.setColor(*color, 1)
        return b

    def build_city(self):
        city = self.render.attachNewNode("city")
        self.box(city, (0, 0, -1), (360, 360, 2), (.25, .5, .28))
        for k in range(-GRID, GRID + 1):
            c = k * ROAD
            self.box(city, (c, 0, .02), (10, 330, .04), (.16, .16, .18))
            self.box(city, (0, c, .03), (330, 10, .04), (.16, .16, .18))
            for d in range(-160, 161, 8):
                if abs(d - round(d / ROAD) * ROAD) > 6:
                    self.box(city, (c, d, .06), (.25, 3, .02), (.95, .85, .3))
                    self.box(city, (d, c, .07), (3, .25, .02), (.95, .85, .3))
        palette = [(.9, .45, .55), (.3, .7, .8), (.95, .75, .4), (.6, .5, .85), (.85, .85, .9)]
        for i in range(-GRID, GRID):
            for j in range(-GRID, GRID):
                x, y = i * ROAD + 20, j * ROAD + 20
                self.box(city, (x, y, .05), (30, 30, .1), (.6, .6, .62))
                if (i + j) % 5 == 0:   # park
                    self.box(city, (x, y, .12), (24, 24, .1), (.3, .65, .3))
                    for tx in (-7, 7):
                        for ty in (-7, 7):
                            self.box(city, (x + tx, y + ty, 1.5), (.7, .7, 3), (.45, .3, .2))
                            self.box(city, (x + tx, y + ty, 4), (3.5, 3.5, 2.5), (.15, .5, .25))
                            self.walls.append((x + tx - .4, y + ty - .4, x + tx + .4, y + ty + .4))
                    continue
                w, d, h = random.uniform(18, 25), random.uniform(18, 25), random.uniform(8, 32)
                self.box(city, (x, y, h / 2), (w, d, h), random.choice(palette))
                for z in range(3, int(h) - 1, 4):
                    self.box(city, (x, y, z), (w + .15, d + .15, 1.2), (.2, .3, .45))
                self.walls.append((x - w / 2, y - d / 2, x + w / 2, y + d / 2))
        city.flattenStrong()

    def setup_lights(self):
        self.amb, self.sun = AmbientLight("a"), DirectionalLight("s")
        self.render.setLight(self.render.attachNewNode(self.amb))
        sun = self.render.attachNewNode(self.sun)
        sun.setHpr(35, -55, 0)
        self.render.setLight(sun)

    def blocked(self, x, y, r):
        if abs(x) > LIMIT or abs(y) > LIMIT:
            return True
        return any(math.hypot(x - min(max(x, a), c), y - min(max(y, b), d)) < r
                   for a, b, c, d in self.walls)

    def move(self, actor, dx, dy):
        """Move with wall sliding, in small steps. Returns True if something was hit."""
        hit = False
        steps = int(max(abs(dx), abs(dy)) / .4) + 1
        for _ in range(steps):
            if not self.blocked(actor.x + dx / steps, actor.y, actor.r):
                actor.x += dx / steps
            else:
                hit = True
            if not self.blocked(actor.x, actor.y + dy / steps, actor.r):
                actor.y += dy / steps
            else:
                hit = True
        return hit

    # ---------- models ----------
    def person(self, shirt):
        n = self.render.attachNewNode("person")
        for sx in (-.22, .22):
            self.box(n, (sx, 0, .45), (.3, .3, .9), (.15, .15, .3))
        self.box(n, (0, 0, 1.3), (.85, .45, .85), shirt)
        self.box(n, (0, 0, 2), (.5, .5, .5), (.85, .65, .5))
        n.flattenStrong()
        return n

    def car(self, color, police=False):
        n = self.render.attachNewNode("car")
        self.box(n, (0, 0, .75), (2.2, 4.4, .8), color)
        self.box(n, (0, -.3, 1.45), (1.9, 2.2, .7), (.2, .3, .4))
        for sx in (-1.1, 1.1):
            for sy in (-1.4, 1.4):
                self.box(n, (sx, sy, .4), (.4, .9, .8), (.05, .05, .05))
        for sx in (-.65, .65):
            self.box(n, (sx, 2.22, .8), (.5, .1, .25), (1, 1, .7))
        if police:
            self.box(n, (-.45, -.3, 1.95), (.8, .5, .25), (1, .1, .1))
            self.box(n, (.45, -.3, 1.95), (.8, .5, .25), (.1, .3, 1))
        n.flattenStrong()
        return n

    # ---------- game state ----------
    def reset(self):
        for a in self.traffic + self.peds + self.cops:
            a.node.removeNode()
        for name in ("player", "ride", "marker", "tracer"):
            if getattr(self, name, None):
                node = getattr(self, name)
                (node.node if isinstance(node, Actor) else node).removeNode()
        self.tracer, self.driving = None, False
        self.player = Actor(self.person((1, .3, .6)), 5.5, -3)
        self.ride = Actor(self.car((1, .5, .1)), 2.5, 0, 0, 1.3)
        self.traffic, self.peds, self.cops = [], [], []
        for i in range(18):
            road = random.randint(-GRID, GRID) * ROAD
            s, pos = random.choice((-1, 1)), random.uniform(-160, 160)
            if abs(pos) < 25:
                pos += 60
            vertical = i % 2 == 0
            x, y = (road + 2.5 * s, pos) if vertical else (pos, road - 2.5 * s)
            h = (0 if s > 0 else 180) if vertical else (-90 if s > 0 else 90)
            car = Actor(self.car((random.random(), random.random(), random.random())), x, y, h, 1.3)
            car.speed = random.uniform(8, 13)
            self.traffic.append(car)
        for i in range(30):
            road = random.randint(-GRID, GRID) * ROAD + random.choice((-6, 6))
            pos = random.uniform(-160, 160)
            x, y, h = (road, pos, 0) if i % 2 else (pos, road, 90)
            ped = Actor(self.person((random.random(), random.random(), random.random())),
                        x, y, h + random.choice((0, 180)), .5)
            self.peds.append(ped)
        self.health, self.money, self.jobs = 100.0, 0, 0
        self.stars, self.calm, self.day_time = 0, 0.0, 0.0
        self.message, self.message_time, self.over = "Welcome to Neon Coast!", 4, False
        self.marker = self.render.attachNewNode("marker")
        self.box(self.marker, (0, 0, 6), (1, 1, 12), (1, .9, 0)).setLightOff()
        self.new_job()

    def new_job(self):
        while True:
            x, y = random.randint(-3, 3) * ROAD, random.randint(-3, 3) * ROAD
            if math.hypot(x - self.player.x, y - self.player.y) > 60:
                break
        self.marker.setPos(x, y, 0)

    def say(self, text):
        self.message, self.message_time = text, 3

    def crime(self, level=1):
        self.stars, self.calm = min(5, self.stars + level), 0

    def active(self):
        return self.ride if self.driving else self.player

    def toggle_car(self):
        if self.over:
            return
        if not self.driving:
            if self.player.dist(self.ride) < 5:
                self.driving = True
                self.player.node.hide()
            else:
                self.say("Get closer to your orange car")
        elif abs(self.ride.speed) < 4:
            for side in (-90, 90, 180, 0):
                fx, fy = forward(self.ride.h + side)
                x, y = self.ride.x + fx * 3, self.ride.y + fy * 3
                if not self.blocked(x, y, self.player.r):
                    self.player.x, self.player.y, self.player.h = x, y, self.ride.h
                    self.driving, self.ride.speed = False, 0
                    self.player.sync()
                    self.player.node.show()
                    return
        else:
            self.say("Slow down before getting out")

    def shoot(self):
        if self.over or self.driving:
            return
        p = self.player
        fx, fy = forward(p.h)
        best, reach = None, 35
        for a in self.peds + self.cops:
            dx, dy = a.x - p.x, a.y - p.y
            along, side = dx * fx + dy * fy, abs(dx * fy - dy * fx)
            if not a.down and 0 < along < reach and side < 1.5 and self.clear(p, a.x, a.y):
                best, reach = a, along
        if self.tracer:
            self.tracer.removeNode()
        line = LineSegs()
        line.setColor(1, 1, .3, 1)
        line.setThickness(3)
        line.moveTo(p.x, p.y, 1.4)
        line.drawTo(p.x + fx * reach, p.y + fy * reach, 1.4)
        self.tracer = self.render.attachNewNode(line.create())
        self.tracer.setLightOff()
        self.tracer_time = .08
        self.crime()
        if best:
            self.knock(best)

    def knock(self, a):
        a.down, a.speed = 8.0, 0
        a.node.setP(-90)
        a.node.setZ(.4)

    def clear(self, a, x, y):
        steps = int(math.hypot(x - a.x, y - a.y)) + 1
        return not any(self.blocked(a.x + (x - a.x) * i / steps, a.y + (y - a.y) * i / steps, .3)
                       for i in range(steps + 1))

    # ---------- HUD ----------
    def setup_hud(self):
        def text(parent, pos, align, scale=.055):
            return OnscreenText(parent=parent, pos=pos, align=align, scale=scale,
                                fg=(1, 1, 1, 1), shadow=(0, 0, 0, 1), mayChange=True)
        self.stats = text(self.a2dTopLeft, (.05, -.09), TextNode.ALeft)
        self.info = text(self.aspect2d, (0, .8), TextNode.ACenter, .07)
        self.help = text(self.a2dBottomLeft, (.05, .07), TextNode.ALeft, .042)
        self.help.setText("W/S move  A/D turn  SHIFT sprint  F car  SPACE shoot  R restart  ESC quit")
        self.map = self.a2dTopRight.attachNewNode("map")
        self.map.setPos(-.33, 0, -.33)
        self.card(self.map, .3, (0, 0, 0, .6))
        self.dots = self.map.attachNewNode("dots")

    def card(self, parent, half, color, x=0, z=0):
        cm = CardMaker("c")
        cm.setFrame(-half, half, -half, half)
        c = parent.attachNewNode(cm.generate())
        c.setPos(x, 0, z)
        c.setColor(*color)
        c.setTransparency(True)
        return c

    def draw_map(self):
        self.dots.node().removeAllChildren()
        s = .29 / LIMIT
        items = [(c.x, c.y, (.2, .4, 1, 1)) for c in self.cops]
        items += [(self.ride.x, self.ride.y, (1, .5, 0, 1)),
                  (self.marker.getX(), self.marker.getY(), (1, 1, 0, 1)),
                  (self.active().x, self.active().y, (1, .2, .6, 1))]
        for x, y, color in items:
            self.card(self.dots, .009, color, x * s, y * s)

    # ---------- update ----------
    def key(self, name):
        if not self.mouseWatcherNode or not self.mouseWatcherNode.node():
            return False
        watcher = self.mouseWatcherNode.node()
        button = KeyboardButton.shift() if name == "shift" else KeyboardButton.asciiKey(name)
        return watcher.isButtonDown(button)

    def update_player(self, dt):
        drive = self.key("w") - self.key("s")
        turn = self.key("a") - self.key("d")
        if not self.driving:
            p = self.player
            p.h += turn * 160 * dt
            fx, fy = forward(p.h)
            speed = drive * (14 if self.key("shift") else 7)
            self.move(p, fx * speed * dt, fy * speed * dt)
            p.sync()
            return
        c = self.ride
        c.speed += drive * 18 * dt
        c.speed *= math.exp(-(.4 if drive else 1.2) * dt)
        c.speed = max(-10, min(32, c.speed))
        c.h += turn * 90 * dt * max(-1, min(1, c.speed / 10))
        fx, fy = forward(c.h)
        if self.move(c, fx * c.speed * dt, fy * c.speed * dt):
            if abs(c.speed) > 15:
                self.health -= abs(c.speed) * .4
            c.speed *= -.25
        c.sync()

    def update_world(self, dt):
        me = self.active()
        for t in self.traffic:
            fx, fy = forward(t.h)
            ahead = any(0 < (o.x - t.x) * fx + (o.y - t.y) * fy < 7
                        and abs((o.x - t.x) * fy - (o.y - t.y) * fx) < 2
                        for o in (me, self.ride))
            if not ahead:
                t.x += fx * t.speed * dt
                t.y += fy * t.speed * dt
                t.x = (t.x + 165) % 330 - 165
                t.y = (t.y + 165) % 330 - 165
                t.sync()
            if self.driving and t.dist(me) < 3:
                if abs(me.speed) > 8:
                    self.health -= 8
                nx, ny = (me.x - t.x) / (t.dist(me) or 1), (me.y - t.y) / (t.dist(me) or 1)
                self.move(me, nx * 1.5, ny * 1.5)
                me.speed *= .3
        for a in self.peds + self.cops:
            if a.down:
                a.down = max(0, a.down - dt)
                if not a.down:
                    a.node.setP(0)
                    a.sync()
        for p in self.peds:
            if p.down:
                continue
            if self.driving and abs(me.speed) > 6 and p.dist(me) < 2:
                self.knock(p)
                self.crime()
                continue
            fx, fy = forward(p.h)
            if self.move(p, fx * 2 * dt, fy * 2 * dt):
                p.h += 180
            p.sync()

    def update_police(self, dt):
        me = self.active()
        while len(self.cops) < self.stars:
            x = random.choice((-GRID, GRID)) * ROAD
            y = random.randint(-GRID, GRID) * ROAD
            self.cops.append(Actor(self.car((.95, .95, 1), True), x, y, 0, 1.3))
        near = False
        for c in self.cops:
            if c.down:
                continue
            d = c.dist(me)
            near = near or d < 45
            if d < 30 and self.clear(c, me.x, me.y):
                tx, ty, c.target = me.x, me.y, None
            else:
                if c.target is None:
                    c.target = (round(c.x / ROAD) * ROAD, round(c.y / ROAD) * ROAD)
                if math.hypot(c.target[0] - c.x, c.target[1] - c.y) < 1:
                    x, y = c.target
                    options = [(x + a, y + b) for a, b in ((ROAD, 0), (-ROAD, 0), (0, ROAD), (0, -ROAD))
                               if abs(x + a) <= GRID * ROAD and abs(y + b) <= GRID * ROAD]
                    c.target = min(options, key=lambda o: math.hypot(o[0] - me.x, o[1] - me.y))
                tx, ty = c.target
            gap = math.hypot(tx - c.x, ty - c.y)
            if gap > .5 and d > 3:
                step = min(gap, (11 + self.stars) * dt)
                c.h = heading_to(tx - c.x, ty - c.y)
                if self.move(c, (tx - c.x) / gap * step, (ty - c.y) / gap * step):
                    c.target = None
                c.sync()
            if d < 4:
                self.health -= (4 if self.driving else 12) * dt
        if self.stars:
            self.calm = 0 if near else self.calm + dt
            if self.calm > 8:
                self.stars, self.calm = 0, 0
                self.say("You lost the police")
        if not self.stars:
            for c in self.cops:
                c.node.removeNode()
            self.cops = []

    def update_camera(self):
        me = self.active()
        fx, fy = forward(me.h)
        back, height = (16, 8) if self.driving else (10, 6)
        while back > 2 and self.blocked(me.x - fx * back, me.y - fy * back, .5):
            back -= .5
        self.camera.setPos(me.x - fx * back, me.y - fy * back, height)
        self.camera.lookAt(me.x + fx * 4, me.y + fy * 4, 1.5)

    def update(self, task):
        dt = min(self.clock_dt(), .05)
        if not self.over:
            self.update_player(dt)
            self.update_world(dt)
            self.update_police(dt)
            me = self.active()
            if math.hypot(me.x - self.marker.getX(), me.y - self.marker.getY()) < 5:
                self.jobs += 1
                reward = 250 + self.jobs * 50
                self.money += reward
                self.health = min(100, self.health + 20)
                self.say(f"Delivery complete! +${reward}")
                self.new_job()
            if self.health <= 0:
                self.health, self.over = 0, True
        self.day_time += dt
        light = .6 + .4 * math.cos(self.day_time * math.tau / 180)   # 3 minute day/night
        self.setBackgroundColor(.45 * light, .65 * light, .95 * light)
        self.amb.setColor((.25 + .25 * light, .25 + .25 * light, .4 + .15 * light, 1))
        self.sun.setColor((.8 * light, .7 * light, .6 * light, 1))
        self.message_time -= dt
        self.info.setText("WASTED - press R to restart" if self.over
                          else self.message if self.message_time > 0 else "")
        distance = math.hypot(self.active().x - self.marker.getX(), self.active().y - self.marker.getY())
        self.stats.setText(f"HEALTH {math.ceil(self.health)}\nCASH ${self.money}\n"
                           f"WANTED {'*' * self.stars or '-'}\nDELIVERY {int(distance)} m")
        if self.tracer:
            self.tracer_time -= dt
            if self.tracer_time <= 0:
                self.tracer.removeNode()
                self.tracer = None
        self.draw_map()
        self.update_camera()
        return task.cont

    def clock_dt(self):
        from panda3d.core import ClockObject
        return ClockObject.getGlobalClock().getDt()


if __name__ == "__main__":
    Game().run()
