export interface MoodleWarning {
  item?: string;
  itemid?: number;
  warningcode?: string;
  message?: string;
}

export interface MoodleFunction {
  name: string;
  version?: string;
}

export interface MoodleSiteInfo {
  sitename: string;
  release: string;
  version: string;
  siteurl: string;
  userid: number;
  functions?: MoodleFunction[];
}

export interface MoodleAssignment {
  id: number;
  cmid: number;
  name: string;
  duedate: number;
  cutoffdate?: number;
  allowsubmissionsfromdate?: number;
  timemodified?: number;
}

export interface MoodleAssignmentCourse {
  id: number;
  fullname: string;
  shortname?: string;
  assignments?: MoodleAssignment[];
}

export interface MoodleAssignmentsResponse {
  courses: MoodleAssignmentCourse[];
  warnings?: MoodleWarning[];
}

export interface MoodleModule {
  id: number;
  instance: number;
  modname: string;
  name: string;
  url?: string | null;
  description?: string | null;
  uservisible?: boolean;
}

export interface MoodleCourseSection {
  id: number;
  name: string;
  summary?: string | null;
  modules?: MoodleModule[];
}

export interface MoodleForum {
  id: number;
  course: number;
  cmid?: number;
  name: string;
  type: string;
  numdiscussions?: number;
  unreadpostscount?: number;
  cancreatediscussions?: boolean;
}

export interface MoodleForumsResponse {
  forums: MoodleForum[];
  warnings?: MoodleWarning[];
}

export interface MoodleForumAccess {
  canviewdiscussion: boolean;
  canstartdiscussion: boolean;
  canreplypost: boolean;
  canviewqandawithoutposting?: boolean;
  cancreateattachment?: boolean;
  candeleteownpost?: boolean;
  warnings?: MoodleWarning[];
}

export interface MoodleForumDiscussion {
  id: number;
  name: string;
  groupid: number;
  timemodified: number;
  numreplies: number;
  userid?: number | null;
  firstpostid?: number;
  url?: string;
}

export interface MoodleForumDiscussionsResponse {
  discussions: MoodleForumDiscussion[];
  warnings?: MoodleWarning[];
}

export interface MoodleAssignmentStatus {
  lastattempt?: {
    submission?: {
      id?: number;
      status?: string;
      timemodified?: number;
      timesubmitted?: number;
    };
    grade?: {
      grade?: string | null;
      grader?: number;
      timemodified?: number;
    };
  };
  feedback?: {
    grade?: {
      grade?: string | null;
      timemodified?: number;
    };
    gradefordisplay?: string | null;
    plugins?: Array<{
      type?: string;
      editorfields?: Array<{
        name?: string;
        text?: string;
        format?: number;
      }>;
    }>;
  };
  assignmentdata?: {
    duedate?: number;
    cutoffdate?: number;
  };
  warnings?: MoodleWarning[];
}

export interface MoodleGradeItem {
  id: number;
  itemname: string;
  itemtype: string;
  rawgrade?: number | null;
  gradeformatted?: string | null;
  feedback?: string | null;
}

export interface MoodleUserGradeTable {
  courseid: number;
  gradeitems: MoodleGradeItem[];
}

export interface MoodleGradeItemsResponse {
  usergrades: MoodleUserGradeTable[];
  warnings?: MoodleWarning[];
}

export interface MoodleCalendarEvent {
  id: number;
  name: string;
  description?: string | null;
  timestart?: number;
  timeduration?: number;
  courseid?: number;
  eventtype?: string;
  modulename?: string;
  instance?: number;
  url?: string;
}

export interface MoodleCalendarResponse {
  events: MoodleCalendarEvent[];
  warnings?: MoodleWarning[];
}

export function warningMessages(warnings: MoodleWarning[] | undefined): string[] {
  return (warnings ?? [])
    .map((warning) => warning.message ?? warning.warningcode)
    .filter((message): message is string => Boolean(message));
}
