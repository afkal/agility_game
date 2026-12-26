// Shared numbers of the game world. Units are pixels and seconds; y grows
// upwards, as in the original Bevy version, so values port unchanged.

/** Size of the visible game world. Phones scale it to fit. */
export const WORLD_WIDTH = 1280;
export const WORLD_HEIGHT = 800;

/**
 * Longest frame time the rules simulate in one step. A longer stall is
 * simulated as if it were this long, so nothing tunnels through thin obstacles.
 */
export const MAX_FRAME_DELTA = 1 / 30;

export const GRAVITY = 1800;
export const JUMP_VELOCITY = 800;

/** The dog's collision box (body and feet), smaller than its picture. */
export const DOG_HALF_SIZE = { x: 30, y: 34 } as const;

/** Where the dog normally runs, measured from the left edge of the view. */
export const HOME_FROM_LEFT_EDGE = 320;
/**
 * How strongly the dog runs back towards its home position after being held
 * back, and the most extra speed it uses for that.
 */
export const CATCH_UP_GAIN = 3;
export const MAX_CATCH_UP_SPEED = 160;

/** A jump still works for this long after running off an edge. */
export const COYOTE_TIME = 0.1;
/** A jump pressed this long before landing still fires on landing. */
export const JUMP_BUFFER_TIME = 0.12;

export const STARTING_HEARTS = 3;
/** After a respawn the dog cannot lose a heart for this long. */
export const RESPAWN_GRACE = 2;
export const SNOWBALL_RADIUS = 32;
/** Snowballs roll towards the dog at this speed. */
export const SNOWBALL_SPEED = 130;
export const SNOWBALL_GRAVITY = 1200;
/** Snowball hits use a slightly smaller box, so a near miss is a miss. */
export const SNOWBALL_HIT_SHRINK = 8;

export const GROUND_TOP = -300;
export const GROUND_BOTTOM = -400;
/** Falling below this height means the dog fell into a gap. */
export const FALL_LIMIT = -520;

export const HURDLE_WIDTH = 16;
export const HURDLE_HEIGHT = 45;
export const COOKIE_RADIUS = 18;
/** A prize bone is worth this many treats, and is this much bigger to catch. */
export const PRIZE_VALUE = 25;
export const PRIZE_SCALE = 1.4;
/** How close the dog must come to a power-up to pick it up: a little more than a treat, since there are few. */
export const POWER_UP_RADIUS = 30;
/** A heart waiting on the course, which gives back a lost one. */
export const HEART_RADIUS = 26;

/** A snowman on the course: the dog must jump clear of it, and knocking it costs a heart. */
export const SNOWMAN_WIDTH = 40;
export const SNOWMAN_HEIGHT = 74;
/** Snowman hits use a narrower box, so brushing its round sides is a miss. */
export const SNOWMAN_HIT_SHRINK = 8;

/**
 * A ring on a post. Its middle sits at the top of a single jump; the dog
 * passes cleanly only if its body is inside the opening as it goes through.
 */
export const RING_CENTER_HEIGHT = 212;
export const RING_INNER_RADIUS = 58;
export const RING_FRAME = 10;
/** Leeway for brushing the ring's edge, so a near miss counts as through. */
export const RING_SLACK = 8;

/** Icicles hang down to this height over the snow: a standing dog fits under, a jumping one hits them. */
export const ICICLE_BOTTOM = 150;

/**
 * A single icicle hanging from a cabin's snowy eave, as low as the icicle
 * ceilings. Some drop when the dog comes this close, land well before it and
 * stick up from the snow as a spike to jump over; the rest stay hanging until
 * the dog has passed, and a jump under them hits them. The eave sits just
 * above the top of a single jump and reaches higher than a second jump, so
 * there is no way over: a jump that reaches it bumps and falls back down,
 * often onto the icicle.
 */
export const EAVE_BOTTOM = 258;
export const EAVE_TOP = 390;
export const EAVE_HALF_WIDTH = 140;
export const FALLING_ICICLE_DROP_DISTANCE = 340;
export const FALLING_ICICLE_HALF_WIDTH = 9;
export const FALLING_ICICLE_GRAVITY = 1400;
/** A landed icicle sticks up this far out of the snow. */
export const ICICLE_SPIKE_HEIGHT = 44;

/** A seesaw plank: its far end starts up in the air and tips down once the dog passes the middle. */
export const SEESAW_LENGTH = 440;
export const SEESAW_HEIGHT = 180;
/** Seconds after the dog passes the middle before the plank starts to tip, as its weight shifts. */
export const SEESAW_TIP_DELAY = 0.15;
/** Seconds the plank takes to tip from one end to the other. */
export const SEESAW_TIP_TIME = 0.55;

/** A tunnel's inside is this high: the dog only fits by crawling. */
export const TUNNEL_INNER_HEIGHT = 44;
/** The tunnel's outside height; its top can be run on. */
export const TUNNEL_HEIGHT = 100;
/** Half the dog's height while it crawls through a tunnel. */
export const CRAWL_HALF_HEIGHT = 19;
/** The dog starts crawling this far before the tunnel mouth. */
export const CRAWL_LOOKAHEAD = 24;

/** A second tap in the air jumps again from there, once per jump, this fast. */
export const AIR_JUMP_VELOCITY = 650;
/**
 * The second jump only works until the dog falls this fast. A tap later in
 * the fall is kept for the landing instead, as before.
 */
export const AIR_JUMP_LATEST_FALL = 450;

/** Fixed course speed of door 1, the original level's normal pace. */
export const DOOR_ONE_SPEED = 200;

/**
 * The dog walk: a long plank high over the snow with a ramp up at each end.
 * Gift boxes on the plank knock the dog off if it runs into them; it drops
 * to the snow below without losing a heart.
 */
export const DOG_WALK_HEIGHT = 150;
export const DOG_WALK_RAMP = 260;
/** A gift box on the plank, to jump over. */
export const BEAM_GIFT_WIDTH = 40;
export const BEAM_GIFT_HEIGHT = 32;
/** Centre to centre of two gift boxes side by side, cleared in one jump. */
export const BEAM_GIFT_PAIR = 40;

/** Weave poles stand this far apart; the dog weaves through them by itself. */
export const WEAVE_POLE_SPACING = 56;
/** Winding through the weave poles slows the dog down to this share of the course speed by the last pole. */
export const WEAVE_SLOWEST = 0.75;
/** Past the last weave pole the dog is back to full speed within this distance. */
export const WEAVE_RECOVERY = 220;

/**
 * On ice the dog stops running and slides: it keeps the speed it had and
 * slows down, but never below this share of the course speed. A jump from
 * the ice gets no grip and stays low.
 */
export const ICE_FRICTION = 90;
export const ICE_SLOWEST = 0.7;
export const ICE_JUMP_SHARE = 0.7;

/**
 * Elves on the snowbanks behind the course throw snowballs that land on it.
 * A ball flies this long, is dangerous only as it comes down, and stays as a
 * lump of snow to jump over.
 */
export const ELF_FLIGHT_TIME = 1.3;
/** An elf far back in the landscape throws from higher up, and its ball flies longer. */
export const ELF_FAR_FLIGHT_TIME = 2;
/** The last part of the flight, as a share, when the ball can hit the dog. */
export const ELF_HIT_SHARE = 0.2;
export const ELF_BALL_RADIUS = 20;
export const SNOW_LUMP_WIDTH = 44;
export const SNOW_LUMP_HEIGHT = 34;

/**
 * Reindeer running towards the dog, each at its own speed, to be jumped
 * over: the faster one comes, the earlier the jump.
 */
export const REINDEER_WIDTH = 80;
export const REINDEER_HEIGHT = 64;
/** Where a reindeer starts running, from where the dog runs: the right edge of the view. */
export const REINDEER_START_AHEAD = 960;

/** In a gust of headwind the dog moves forward only this share as fast in the air. */
export const GUST_SHARE = 0.7;

/**
 * Spring branches (Winter Summit) work like a jump from the ground, made
 * stronger: landing on one bounces the dog up by itself, about 250 px, and a
 * jump on it (with the ground's jump buffer and coyote time) is the jump
 * times SPRING_JUMP_FACTOR, about 520 px.
 */
export const SPRING_BOUNCE_VELOCITY = 950;
export const SPRING_JUMP_FACTOR = 1.7;
/** Crumbling branches hold this long after the dog lands on one, shaking, then drop. */
export const CRUMBLE_DELAY = 0.4;
/** How long a dropped crumbling branch takes to fall out of sight, for drawing. */
export const CRUMBLE_FALL_TIME = 0.6;
/** A gap at least this wide is a lake (Winter Summit): no jump crosses it, and it is drawn as open water. */
export const LAKE_MIN_WIDTH = 700;
