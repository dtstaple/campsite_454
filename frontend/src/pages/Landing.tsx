/**
 * The homepage (TM05-68).
 *
 * The hero keeps the original front door's copy, next to a short recording of the map.
 * Below it, three short sections walk through what the app does today, each next to a
 * screenshot of it. Then one line on coverage, one way in, and the data credits.
 *
 * Every sentence here describes something the app does now; check the code before
 * adding one. The media lives in public/media/.
 */

import { Link } from "react-router-dom";
import { IMAGERY_ATTRIBUTION } from "../basemap/satellite";
import FeatureMedia from "../home/FeatureMedia";
import "../home/home.css";
import { useSession } from "../session";

interface Feature {
  id: string;
  title: string;
  body: string;
  image: { src: string; alt: string; width: number; height: number };
}

// The recording comes from an earlier build, so this describes what it shows the app
// doing, not the places in it.
const HERO_VIDEO = {
  src: "/media/hero.mp4",
  poster: "/media/hero-poster.jpg",
  description:
    "A trail highlighted on the map with its elevation profile, numbered campsites along " +
    "it, and one campsite's panel explaining its score.",
};

const FEATURES: Feature[] = [
  {
    id: "regions",
    title: "Choose where to explore",
    body:
      "Start by picking a region. Each one shows how many named trails are mapped there, " +
      "and choosing it takes the map straight to that area.",
    image: {
      src: "/media/route-preview.jpg",
      width: 1240,
      height: 813,
      alt: "The region picker, asking where you want to explore, with each available region shown as a card with its outline and number of trails.",
    },
  },
  {
    id: "trails",
    title: "Browse a region's trails",
    body:
      "Every named trail in the region gets a card with its length, total climb, " +
      "difficulty, whether it is out and back or point to point, and its elevation " +
      "profile. Each card also says how many mapped campsites are close to the trail. " +
      "Sort and filter the list, then choose a trail to open it on the map.",
    image: {
      src: "/media/campsites-along-trail.jpg",
      width: 1600,
      height: 908,
      alt: "A grid of trail cards, each with distance, elevation gain, difficulty, an elevation profile line and a count of nearby campsites.",
    },
  },
  {
    id: "score",
    title: "See why a site scored what it did",
    body:
      "Open a campsite and you get a score out of 100, broken down factor by factor: how " +
      "far the water is, how close the trail is, the forecast, how flat the ground is, how " +
      "well it drains, how sheltered it is and what you can see from it. Each factor says " +
      "why, in plain numbers, and the panel says whether you are allowed to camp there.",
    image: {
      src: "/media/site-score.jpg",
      width: 1600,
      height: 1188,
      alt: "A campsite open beside a 3D satellite map, scoring 97 out of 100, with a line for each factor such as distance to water, trail access, weather and slope, and a note that camping is permitted.",
    },
  },
];

const SOURCES: { what: string; who: string; href: string }[] = [
  {
    what: "Trails, routes and campsites",
    who: "© OpenStreetMap contributors",
    href: "https://www.openstreetmap.org/copyright",
  },
  {
    what: "Lakes and streams",
    who: "USGS National Hydrography Dataset (NHD)",
    href: "https://www.usgs.gov/national-hydrography",
  },
  {
    what: "Elevation profiles and slope",
    who: "USGS 3D Elevation Program (3DEP)",
    href: "https://www.usgs.gov/3d-elevation-program",
  },
  {
    what: "Public land",
    who: "USGS Protected Areas Database of the United States (PAD-US)",
    href: "https://www.usgs.gov/programs/gap-analysis-project/science/pad-us-data-overview",
  },
  {
    what: "Federal campgrounds",
    who: "Recreation.gov (RIDB)",
    href: "https://ridb.recreation.gov/",
  },
  {
    what: "Satellite imagery",
    // The same credit the map shows (basemap/satellite.ts), without its link markup.
    who: IMAGERY_ATTRIBUTION.replace(/<[^>]+>/g, ""),
    href: "https://goto.arcgisonline.com/maps/World_Imagery",
  },
];

export default function Landing() {
  const { session } = useSession();

  return (
    <main className="page page-home">
      <div className="home">
        <section className="home-hero" aria-labelledby="home-title">
          <div className="home-hero-text">
            <p className="eyebrow">Backcountry exploration</p>

            <h1 id="home-title" className="home-title">
              Find where to spend the night.
            </h1>

            <p className="home-lede">
              Explore the trails and terrain of the Adirondacks and the White Mountains, then
              find a place to stop. CampSite scores backcountry sites on how close the water
              is, how flat the ground is, whether a trail reaches them, and whether you are
              allowed to camp there.
            </p>

            <div className="home-actions">
              <Link to="/discover" className="button-primary button-lg">
                Explore the map
              </Link>
              {!session && (
                <span className="home-secondary">
                  <Link to="/register" className="link-button">
                    Create an account
                  </Link>{" "}
                  to save the sites you like, or{" "}
                  <Link to="/login" className="link-button">
                    sign in
                  </Link>
                  .
                </span>
              )}
            </div>
          </div>

          <FeatureMedia kind="video" {...HERO_VIDEO} />
        </section>

        {FEATURES.map((feature, index) => (
          <section
            key={feature.id}
            className={`home-feature${index % 2 === 0 ? " is-flipped" : ""}`}
            aria-labelledby={`feature-${feature.id}`}
          >
            <div className="home-feature-text">
              <h2 id={`feature-${feature.id}`} className="home-feature-title">
                {feature.title}
              </h2>
              <p className="home-feature-body">{feature.body}</p>
            </div>
            <FeatureMedia kind="image" {...feature.image} />
          </section>
        ))}

        <section className="home-coverage" aria-label="Coverage">
          <p>
            Data today covers the Adirondacks in New York and the White Mountains in New
            Hampshire.
          </p>
        </section>

        <section className="home-cta" aria-labelledby="home-cta-title">
          <h2 id="home-cta-title" className="home-cta-title">
            Pick a trail and see where you'd stop for the night.
          </h2>
          <Link to="/discover" className="button-primary button-lg">
            Explore the map
          </Link>
        </section>
      </div>

      <footer className="home-footer">
        <div className="home-footer-inner">
          <h2 className="home-footer-title">Data sources</h2>
          <dl className="home-sources">
            {SOURCES.map((source) => (
              <div key={source.what} className="home-source">
                <dt>{source.what}</dt>
                <dd>
                  <a href={source.href} target="_blank" rel="noopener noreferrer">
                    {source.who}
                  </a>
                </dd>
              </div>
            ))}
          </dl>
          <p className="home-footer-note">
            Basemap and 3D terrain credits are shown on the map itself.
          </p>
        </div>
      </footer>
    </main>
  );
}
