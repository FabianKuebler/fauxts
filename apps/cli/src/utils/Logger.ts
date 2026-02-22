import chalk from 'chalk';

export class Logger {
  public static info(message: string): void {
    console.log(chalk.blue(message));
  }

  public static success(message: string): void {
    console.log(chalk.green(message));
  }

  public static warning(message: string): void {
    console.log(chalk.yellow(message));
  }

  public static error(message: string): void {
    console.error(chalk.red(message));
  }

  public static data(message: string): void {
    console.log(chalk.cyan(message));
  }

  public static dim(message: string): void {
    console.log(chalk.dim(message));
  }

  public static white(message: string): void {
    console.log(chalk.white(message));
  }

  public static gray(message: string): void {
    console.log(chalk.gray(message));
  }
}