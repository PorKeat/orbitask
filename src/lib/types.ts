export type CurrentUser = {
  id: string;
  name: string | null;
  email: string | null;
  image: string | null;
};

export type WorkspaceOption = {
  id: string;
  name: string;
  color: string;
  defaultBoardVisibility?: "PRIVATE" | "WORKSPACE" | "PUBLIC";
  defaultMethodology?:
    | "KANBAN"
    | "SCRUM"
    | "SCRUMBAN"
    | "AGILE"
    | "WATERFALL"
    | "HYBRID";
};

export type SidebarBoard = {
  id: string;
  name: string;
  coverPreset: string;
  coverType: "GRADIENT" | "IMAGE";
};

export type SidebarWorkspace = {
  id: string;
  name: string;
  color: string;
  boards: SidebarBoard[];
};

export type KeycloakCandidate = {
  id: string;
  username: string;
  email: string;
  name: string;
  status: "available" | "member" | "invited";
};


export type MentionNotification = {
  id: string;
  body: string;
  createdAt: string;
  author: { name: string | null; image: string | null };
  card: {
    id: string;
    title: string;
    board: { id: string; name: string };
  };
};
