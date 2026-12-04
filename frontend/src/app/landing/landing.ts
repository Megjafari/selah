import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Logo } from '../brand/logo';
import { NavIcon, NavIconName } from '../layout/nav-icon';

interface Feature {
  icon: NavIconName;
  title: string;
  text: string;
}

// The front page for visitors who are not signed in: what Selah is, with a
// way to sign up or log in.
@Component({
  selector: 'app-landing',
  imports: [RouterLink, Logo, NavIcon],
  templateUrl: './landing.html',
  styleUrl: './landing.css',
})
export class Landing {
  readonly year = new Date().getFullYear();

  readonly features: Feature[] = [
    {
      icon: 'reader',
      title: 'A calm reader',
      text: 'Serif type, a comfortable size and nothing in the way. Read in the King James or a Swedish translation.',
    },
    {
      icon: 'highlight',
      title: 'Highlights and notes',
      text: 'Mark verses in five colours and write notes beside them. Every highlight is gathered in one place.',
    },
    {
      icon: 'plans',
      title: 'Reading plans',
      text: 'The Bible in a year, the Gospels in 30 days and more. Today’s reading is waiting when you open the app.',
    },
    {
      icon: 'overview',
      title: 'See how far you have come',
      text: 'A streak, a year of reading at a glance, and progress through every book of the Bible.',
    },
    {
      icon: 'bookshelf',
      title: 'Your own bookshelf',
      text: 'Keep the books you are reading, want to read and have finished, with ratings, quotes and thoughts.',
    },
    {
      icon: 'canvas',
      title: 'Boards to think on',
      text: 'Lay out notes and quotes on a canvas, one per book or one per idea, and see how they connect.',
    },
  ];
}
