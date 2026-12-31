-- Electro2077 · tables: projects, tutorials
-- Runs after components and people. schema.tables.sql lists all the files.

USE electro2077;



-- ---------------------------------------------------------------------------
-- Projects
-- ---------------------------------------------------------------------------
-- PROJECT:      something to build. based_on is a recursive 1:n; total_cost is derived, so it is not stored.
--               circuit_diagram is a file under public/, like component_image.image.
--
-- PROJECT_STEP: multivalued attribute. step_no is not in the ER diagram: it keeps the steps in order.
--
-- PROJECT_TOOL: multivalued attribute: tools, and small things the store does not sell.
--               Only tool is in the ER diagram. est_price is a rough price for one at other shops (NULL: not counted).
--               reusable: one is enough, however many of the project you build.
--
-- REQUIRES:     PROJECT requires COMPONENT (m:n). Every project needs at least one part (total);
--               scripts/db.reset.mjs checks that, because a foreign key can't.
-- ---------------------------------------------------------------------------

CREATE TABLE project (
  project_id      INT           NOT NULL AUTO_INCREMENT,
  title           VARCHAR(120)  NOT NULL,
  difficulty      VARCHAR(10)   NOT NULL,
  circuit_diagram VARCHAR(255)  NULL,
  based_on        INT           NULL,
  PRIMARY KEY (project_id),
  CONSTRAINT chk_project_difficulty CHECK (difficulty IN ('Easy', 'Medium', 'Hard')),
  CONSTRAINT fk_project_based_on FOREIGN KEY (based_on)
    REFERENCES project (project_id) ON DELETE SET NULL
);

CREATE TABLE project_step (
  project_id INT           NOT NULL,
  step       VARCHAR(500)  NOT NULL,
  step_no    INT           NOT NULL,
  PRIMARY KEY (project_id, step),
  UNIQUE KEY uq_step_order (project_id, step_no),
  CONSTRAINT fk_step_project FOREIGN KEY (project_id)
    REFERENCES project (project_id) ON DELETE CASCADE
);

CREATE TABLE project_tool (
  project_id INT            NOT NULL,
  tool       VARCHAR(100)   NOT NULL,
  quantity   INT            NOT NULL DEFAULT 1,
  est_price  DECIMAL(10,2)  NULL,
  reusable   BOOLEAN        NOT NULL DEFAULT FALSE,
  PRIMARY KEY (project_id, tool),
  CONSTRAINT chk_tool_qty   CHECK (quantity > 0),
  CONSTRAINT chk_tool_price CHECK (est_price > 0),
  CONSTRAINT fk_tool_project FOREIGN KEY (project_id)
    REFERENCES project (project_id) ON DELETE CASCADE
);

CREATE TABLE requires (
  project_id   INT  NOT NULL,
  component_id INT  NOT NULL,
  quantity     INT  NOT NULL,
  PRIMARY KEY (project_id, component_id),
  CONSTRAINT chk_requires_quantity CHECK (quantity > 0),
  CONSTRAINT fk_requires_project FOREIGN KEY (project_id)
    REFERENCES project (project_id) ON DELETE CASCADE,
  CONSTRAINT fk_requires_component FOREIGN KEY (component_id)
    REFERENCES component (component_id) ON DELETE RESTRICT
);












-- ---------------------------------------------------------------------------
-- Tutorials
-- ---------------------------------------------------------------------------
-- TUTORIAL:             written by one EDUCATOR, who writes many.
--
-- TUTORIAL_COMPONENTS:  TUTORIAL covers COMPONENT (m:n). Called COMPONENT_NEEDED in the diagram.
--                       quantity is not in the ER diagram: the cost table needs it, like REQUIRES has for projects.
--
-- TUTORIAL_FEATURED_IN: the PROJECTs a TUTORIAL is featured in (m:n). Called FEATURES in the diagram.
-- ---------------------------------------------------------------------------

CREATE TABLE tutorial (
  tutorial_id INT           NOT NULL AUTO_INCREMENT,
  title       VARCHAR(120)  NOT NULL,
  content     TEXT          NOT NULL,
  video_url   VARCHAR(255)  NULL,
  educator_id INT           NOT NULL,
  PRIMARY KEY (tutorial_id),
  CONSTRAINT chk_tutorial_video CHECK (video_url REGEXP '^https?://'),
  CONSTRAINT fk_tutorial_educator FOREIGN KEY (educator_id)
    REFERENCES educator (user_id) ON DELETE RESTRICT
);

CREATE TABLE tutorial_components (
  tutorial_id  INT  NOT NULL,
  component_id INT  NOT NULL,
  quantity     INT  NOT NULL DEFAULT 1,
  PRIMARY KEY (tutorial_id, component_id),
  CONSTRAINT chk_needed_qty CHECK (quantity > 0),
  CONSTRAINT fk_needed_tutorial FOREIGN KEY (tutorial_id)
    REFERENCES tutorial (tutorial_id) ON DELETE CASCADE,
  CONSTRAINT fk_needed_component FOREIGN KEY (component_id)
    REFERENCES component (component_id) ON DELETE CASCADE
);

CREATE TABLE tutorial_featured_in (
  tutorial_id INT  NOT NULL,
  project_id  INT  NOT NULL,
  PRIMARY KEY (tutorial_id, project_id),
  CONSTRAINT fk_features_tutorial FOREIGN KEY (tutorial_id)
    REFERENCES tutorial (tutorial_id) ON DELETE CASCADE,
  CONSTRAINT fk_features_project FOREIGN KEY (project_id)
    REFERENCES project (project_id) ON DELETE CASCADE
);
