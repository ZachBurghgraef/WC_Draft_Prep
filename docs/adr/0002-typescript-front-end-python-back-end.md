# TypeScript front end, Python back end for analysis

The website is Next.js (TypeScript) and does interactive work, including type coverage and damage calcs, in process. Heavier analysis (log parsing, sims, recommendations, the knowledge graph) runs in a separate Python service that the site drives through jobs, because the data-science tooling Zach wants to use lives in Python.
